// Package app wires dependencies and runs the HTTP server.
package app

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"slices"

	"github.com/OKmeray/chess-engine/internal/config"
	"github.com/OKmeray/chess-engine/internal/infrastructure/cache"
	"github.com/OKmeray/chess-engine/internal/infrastructure/onnx"
	"github.com/OKmeray/chess-engine/internal/infrastructure/postgres"
	"github.com/OKmeray/chess-engine/internal/transport"
	"github.com/OKmeray/chess-engine/internal/transport/rest"
	"github.com/OKmeray/chess-engine/internal/transport/ws"
	"github.com/OKmeray/chess-engine/internal/usecase"
	"go.uber.org/zap"
)

var (
	// ErrNilLogger indicates that a nil logger was provided.
	ErrNilLogger = errors.New("logger must not be nil")
	// ErrWebSocketDrainTimeout indicates WebSocket sessions outlived the shutdown timeout.
	ErrWebSocketDrainTimeout = errors.New("websocket sessions did not drain before shutdown timeout")
)

// Application orchestrates the HTTP server and its underlying dependencies.
type Application struct {
	config    config.Config
	logger    *zap.SugaredLogger
	server    *http.Server
	wsHandler *ws.EngineHandler
	closers   []func() error
}

// New connects to the database and wires the HTTP handlers.
func New(ctx context.Context, cfg config.Config, logger *zap.SugaredLogger) (_ *Application, err error) {
	if logger == nil {
		return nil, ErrNilLogger
	}
	app := &Application{config: cfg, logger: logger}
	defer func() {
		if err != nil {
			err = errors.Join(err, app.Close())
		}
	}()

	db, err := postgres.New(
		ctx,
		cfg.DB.DSN,
		cfg.DB.MaxOpenConns,
		cfg.DB.MaxIdleConns,
		cfg.DB.MaxIdleTime,
	)
	if err != nil {
		return nil, fmt.Errorf("connect database: %w", err)
	}
	app.closers = append(app.closers, db.Close)
	logger.Info("database connection pool established")

	modelRepository := postgres.NewModelRepository(db)
	cacheRepository := cache.NewModelCache(modelRepository, cfg.Server.CacheTTL)
	evalManager := onnx.NewManager(cacheRepository)
	app.closers = append(app.closers, func() error {
		evalManager.CloseAll()
		return nil
	})

	gameCreator := usecase.NewGameCreator(
		evalManager,
		cfg.Engine.MaxNodes,
		cfg.Engine.NumWorkers,
		cfg.Engine.MinimaxDepth,
	)

	modelHandler := rest.NewModelHandler(usecase.NewModelCatalog(modelRepository, onnx.FileExists), logger)
	wsHandler := ws.NewEngineHandler(gameCreator, logger, cfg.Server.WSAllowedOrigins...)
	healthHandler := rest.NewHealthHandler(db, logger)

	mux := transport.NewRouter(transport.RouterConfig{
		ModelHandler:  modelHandler,
		EngineHandler: wsHandler,
		HealthHandler: healthHandler,
	})

	app.wsHandler = wsHandler
	app.server = &http.Server{
		Addr:         cfg.Server.Addr,
		Handler:      mux,
		WriteTimeout: cfg.Server.WriteTimeout,
		ReadTimeout:  cfg.Server.ReadTimeout,
		IdleTimeout:  cfg.Server.IdleTimeout,
	}

	return app, nil
}

// Close releases resources in reverse order; repeated calls are no-ops.
func (app *Application) Close() error {
	var errs []error
	for _, closeFn := range slices.Backward(app.closers) {
		if err := closeFn(); err != nil {
			errs = append(errs, err)
		}
	}
	app.closers = nil
	return errors.Join(errs...)
}

// Run serves HTTP until ctx is cancelled, then shuts down gracefully.
func (app *Application) Run(ctx context.Context) error {
	logger := app.logger
	addr := app.server.Addr

	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", addr)
	if err != nil {
		return fmt.Errorf("listen on %s: %w", addr, err)
	}

	serverErr := make(chan error, 1)
	go func() {
		logger.Infow("server has started", "addr", ln.Addr().String(), "env", app.config.Server.Env)
		if err := app.server.Serve(ln); !errors.Is(err, http.ErrServerClosed) {
			serverErr <- fmt.Errorf("serve http: %w", err)
		}
		close(serverErr)
	}()

	select {
	case err := <-serverErr:
		return err
	case <-ctx.Done():
		logger.Infow("shutdown requested", "reason", context.Cause(ctx))
	}

	timeout := app.config.Server.ShutdownTimeout
	logger.Infow("starting graceful shutdown", "timeout", timeout.String())

	shutdownCtx, cancel := context.WithTimeout(
		context.Background(),
		timeout,
	)
	defer cancel()

	wsDrained := make(chan struct{})
	go func() {
		defer close(wsDrained)
		app.wsHandler.Shutdown()
	}()

	err = app.server.Shutdown(shutdownCtx)
	select {
	case <-wsDrained:
	case <-shutdownCtx.Done():
		// re-check wsDrained
		select {
		case <-wsDrained:
		default:
			err = errors.Join(err, ErrWebSocketDrainTimeout)
		}
	}
	if err != nil {
		return fmt.Errorf("shut down server gracefully: %w", errors.Join(err, app.server.Close()))
	}

	logger.Info("server exited gracefully")

	return nil
}
