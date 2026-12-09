//go:build integration

package app

import (
	"context"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/OKmeray/chess-engine/internal/config"
	"github.com/OKmeray/chess-engine/internal/infrastructure/onnx"
	"github.com/OKmeray/chess-engine/internal/infrastructure/postgres"
	"github.com/golang-migrate/migrate/v4"
	migratepg "github.com/golang-migrate/migrate/v4/database/postgres"
	_ "github.com/golang-migrate/migrate/v4/source/file"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/testcontainers/testcontainers-go"
	tclog "github.com/testcontainers/testcontainers-go/log"
	testcontainerspg "github.com/testcontainers/testcontainers-go/modules/postgres"
	"github.com/testcontainers/testcontainers-go/wait"
	"go.uber.org/zap"
)

func setupTestPostgres(t *testing.T) string {
	t.Helper()

	ctx := context.Background()
	pgContainer, err := testcontainerspg.Run(
		ctx,
		"postgres:17-alpine",
		testcontainerspg.WithDatabase("testdb"),
		testcontainerspg.WithUsername("testuser"),
		testcontainerspg.WithPassword("testpass"),
		testcontainers.WithLogger(tclog.TestLogger(t)),
		testcontainers.WithWaitStrategy(
			wait.ForLog("database system is ready to accept connections").
				WithOccurrence(2).
				WithStartupTimeout(120*time.Second),
		),
	)
	if err != nil {
		t.Fatalf("failed to start postgres container: %v", err)
	}
	t.Cleanup(func() {
		if err := pgContainer.Terminate(ctx); err != nil {
			t.Errorf("failed to terminate postgres container: %v", err)
		}
	})

	connStr, err := pgContainer.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		t.Fatalf("failed to build connection string: %v", err)
	}

	db, err := postgres.New(ctx, connStr, 5, 5, 5*time.Minute)
	if err != nil {
		t.Fatalf("failed to open database connection pool: %v", err)
	}
	defer db.Close()

	driver, err := migratepg.WithInstance(db, &migratepg.Config{})
	if err != nil {
		t.Fatalf("failed to initialize migration driver: %v", err)
	}

	migrationsPath, err := filepath.Abs(filepath.Join("..", "..", "db", "migrations"))
	if err != nil {
		t.Fatalf("failed to resolve migrations path: %v", err)
	}

	m, err := migrate.NewWithDatabaseInstance(
		"file://"+filepath.ToSlash(migrationsPath),
		"postgres", driver,
	)
	if err != nil {
		t.Fatalf("failed to configure migrate instance: %v", err)
	}

	if err := m.Up(); err != nil && !errors.Is(err, migrate.ErrNoChange) {
		t.Fatalf("failed to execute migrations: %v", err)
	}

	return connStr
}

func resolveIntegrationONNXLib(t *testing.T) string {
	t.Helper()

	if p := os.Getenv("ONNX_LIB_PATH"); p != "" {
		if _, err := os.Stat(p); err == nil {
			return p
		}
	}

	libPath := filepath.Join("..", "..", config.DefaultONNXLibPath())
	if _, err := os.Stat(libPath); err != nil {
		t.Skipf("skipping integration test: ONNX library not found at %q", libPath)
	}
	return libPath
}

func TestApplication_EndToEnd_Integration(t *testing.T) {
	dsn := setupTestPostgres(t)
	libPath := resolveIntegrationONNXLib(t)
	addr := reserveAddr(t)
	logger := zap.NewNop().Sugar()

	cfg := config.Config{
		Server: config.ServerConfig{
			Addr:             addr,
			Env:              "integration",
			WriteTimeout:     5 * time.Second,
			ReadTimeout:      5 * time.Second,
			IdleTimeout:      5 * time.Second,
			ShutdownTimeout:  2 * time.Second,
			CacheTTL:         time.Minute,
			WSAllowedOrigins: []string{"localhost:*"},
		},
		DB: config.DBConfig{
			DSN:          dsn,
			MaxOpenConns: 5,
			MaxIdleConns: 2,
			MaxIdleTime:  time.Minute,
		},
		Engine: config.EngineConfig{
			ONNXLibPath:  libPath,
			MaxNodes:     100,
			NumWorkers:   1,
			MinimaxDepth: 2,
		},
	}

	destroyONNX, err := onnx.InitEnvironment(libPath)
	if err != nil {
		t.Fatalf("failed to initialize ONNX environment: %v", err)
	}
	t.Cleanup(func() {
		if err := destroyONNX(); err != nil {
			t.Errorf("destroyONNX(): unexpected error: %v", err)
		}
	})

	application, err := New(t.Context(), cfg, logger)
	if err != nil {
		t.Fatalf("New(): unexpected error: %v", err)
	}
	t.Cleanup(func() {
		if err := application.Close(); err != nil {
			t.Errorf("application.Close(): unexpected error: %v", err)
		}
	})

	ctx, cancel := context.WithCancel(context.Background())
	errCh := make(chan error, 1)
	go func() {
		errCh <- application.Run(ctx)
	}()

	waitForServerReady(t, "http://"+addr+"/readyz")

	reqCtx, reqCancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer reqCancel()
	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, "http://"+addr+"/api/models", nil)
	if err != nil {
		t.Fatalf("http.NewRequestWithContext(): unexpected error: %v", err)
	}
	resp, err := (&http.Client{}).Do(req)
	if err != nil {
		t.Fatalf("GET /api/models: unexpected error: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Errorf("GET /api/models status = %d, want %d", resp.StatusCode, http.StatusOK)
	}

	cancel()

	select {
	case err := <-errCh:
		if err != nil {
			t.Fatalf("application.Run(ctx): unexpected error: %v", err)
		}
	case <-time.After(3 * time.Second):
		t.Fatalf("application.Run did not shutdown within timeout")
	}
}
