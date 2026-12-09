package app

import (
	"context"
	"errors"
	"net"
	"net/http"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/OKmeray/chess-engine/internal/config"
	"github.com/OKmeray/chess-engine/internal/transport"
	"github.com/OKmeray/chess-engine/internal/transport/ws"
	"github.com/OKmeray/chess-engine/internal/usecase"
	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"go.uber.org/zap"
)

func reserveAddr(t *testing.T) string {
	t.Helper()

	var lc net.ListenConfig
	listener, err := lc.Listen(context.Background(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("failed to listen on ephemeral port: %v", err)
	}
	addr := listener.Addr().String()
	// Close listener so the server can bind to it.
	if err := listener.Close(); err != nil {
		t.Fatalf("failed to close listener: %v", err)
	}
	return addr
}

func waitForServerReady(t *testing.T, url string) {
	t.Helper()

	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, url, nil)
	if err != nil {
		t.Fatalf("http.NewRequestWithContext(%q): unexpected error: %v", url, err)
	}
	client := &http.Client{Timeout: 200 * time.Millisecond}
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		resp, err := client.Do(req)
		if err == nil {
			_ = resp.Body.Close()
			if resp.StatusCode == http.StatusOK {
				return
			}
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("server at %q did not become ready within timeout", url)
}

func TestApplication_Run_GracefulShutdown(t *testing.T) {
	logger := zap.NewNop().Sugar()
	addr := reserveAddr(t)

	cfg := config.Config{
		Server: config.ServerConfig{
			Addr:            addr,
			Env:             "test",
			ShutdownTimeout: 2 * time.Second,
		},
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})

	application := &Application{
		config: cfg,
		logger: logger,
		server: &http.Server{
			Addr:    addr,
			Handler: mux,
		},
	}

	ctx, cancel := context.WithCancel(context.Background())

	errCh := make(chan error, 1)
	go func() {
		errCh <- application.Run(ctx)
	}()

	waitForServerReady(t, "http://"+addr+"/health")

	// Trigger graceful shutdown.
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

func TestApplication_Run_ShutdownTimeout(t *testing.T) {
	logger := zap.NewNop().Sugar()
	addr := reserveAddr(t)

	started := make(chan struct{})
	release := make(chan struct{})
	t.Cleanup(func() {
		close(release)
	})

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
	mux.HandleFunc("/slow", func(w http.ResponseWriter, _ *http.Request) {
		close(started)
		<-release
		w.WriteHeader(http.StatusOK)
	})

	application := &Application{
		config: config.Config{
			Server: config.ServerConfig{
				Addr:            addr,
				Env:             "test",
				ShutdownTimeout: 20 * time.Millisecond,
			},
		},
		logger: logger,
		server: &http.Server{
			Addr:    addr,
			Handler: mux,
		},
	}

	ctx, cancel := context.WithCancel(context.Background())
	errCh := make(chan error, 1)
	go func() {
		errCh <- application.Run(ctx)
	}()

	waitForServerReady(t, "http://"+addr+"/health")

	reqDone := make(chan struct{})
	go func() {
		defer close(reqDone)
		reqCtx, reqCancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer reqCancel()

		req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, "http://"+addr+"/slow", nil)
		if err != nil {
			return
		}
		resp, err := (&http.Client{}).Do(req)
		if err == nil {
			_ = resp.Body.Close()
		}
	}()

	select {
	case <-started:
	case <-time.After(2 * time.Second):
		cancel()
		t.Fatalf("in-flight request did not reach /slow handler")
	}

	cancel()

	select {
	case err := <-errCh:
		if !errors.Is(err, context.DeadlineExceeded) {
			t.Errorf("application.Run(ctx) error = %v, want %v", err, context.DeadlineExceeded)
		}
	case <-time.After(3 * time.Second):
		t.Fatalf("application.Run did not force shutdown within timeout")
	}

	<-reqDone
}

func TestApplication_Run_BindError(t *testing.T) {
	logger := zap.NewNop().Sugar()

	var lc net.ListenConfig
	listener, err := lc.Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("failed to listen on ephemeral port: %v", err)
	}
	defer listener.Close()

	addr := listener.Addr().String()
	application := &Application{
		logger: logger,
		server: &http.Server{
			Addr:    addr,
			Handler: http.NewServeMux(),
		},
	}

	err = application.Run(t.Context())
	var opErr *net.OpError
	if !errors.As(err, &opErr) || opErr.Op != "listen" {
		t.Errorf("application.Run() error = %v, want listen *net.OpError", err)
	}
}

func TestNew_DatabaseConnectionError(t *testing.T) {
	logger := zap.NewNop().Sugar()

	cfg := config.Config{
		DB: config.DBConfig{
			DSN:          "postgres://invalid:invalid@127.0.0.1:54321/invalid?sslmode=disable&connect_timeout=1",
			MaxOpenConns: 1,
			MaxIdleConns: 1,
			MaxIdleTime:  time.Second,
		},
		Server: config.ServerConfig{
			CacheTTL: time.Minute,
		},
	}

	appInstance, err := New(t.Context(), cfg, logger)
	if err == nil {
		_ = appInstance.Close()
		t.Fatalf("New() error = nil, want connection error")
	}
	if appInstance != nil {
		t.Errorf("New() appInstance = %v, want nil", appInstance)
	}
}

func TestNew_NilLogger(t *testing.T) {
	appInstance, err := New(t.Context(), config.Config{}, nil)
	if !errors.Is(err, ErrNilLogger) {
		t.Errorf("New(nil) error = %v, want %v", err, ErrNilLogger)
	}
	if appInstance != nil {
		t.Errorf("New(nil) appInstance = %v, want nil", appInstance)
	}
}

func TestApplication_Close(t *testing.T) {
	errFirst := errors.New("first closer failed")
	errThird := errors.New("third closer failed")

	var order []int
	application := &Application{
		closers: []func() error{
			func() error { order = append(order, 1); return errFirst },
			func() error { order = append(order, 2); return nil },
			func() error { order = append(order, 3); return errThird },
		},
	}

	err := application.Close()
	if !errors.Is(err, errFirst) || !errors.Is(err, errThird) {
		t.Errorf("Close() error = %v, want joined %v and %v", err, errFirst, errThird)
	}
	if want := []int{3, 2, 1}; !slices.Equal(order, want) {
		t.Errorf("Close() order = %v, want %v", order, want)
	}

	if err := application.Close(); err != nil {
		t.Errorf("second Close() error = %v, want nil", err)
	}
	if len(order) != 3 {
		t.Errorf("Len: got %d, want %d", len(order), 3)
	}
}

type wsCancelTrackingFinder struct {
	started   chan struct{}
	cancelled chan struct{}
	allowExit chan struct{}
}

func (f *wsCancelTrackingFinder) FindBestMove(ctx context.Context, _ string, _, _ time.Duration) (string, error) {
	close(f.started)
	<-ctx.Done()
	close(f.cancelled)
	<-f.allowExit
	return "", ctx.Err()
}

type staticWSGameCreator struct {
	finder usecase.MoveFinder
}

func (c *staticWSGameCreator) CreateGame(_ context.Context, _ usecase.EngineType, _ int) (usecase.MoveFinder, error) {
	return c.finder, nil
}

// wsSearch controls an Application with one WebSocket search in progress.
type wsSearch struct {
	finder  *wsCancelTrackingFinder
	release func()             // lets the blocked search return
	cancel  context.CancelFunc // triggers shutdown
	runErr  <-chan error
}

// startWebSocketSearch runs an Application and blocks until a search is in progress.
func startWebSocketSearch(t *testing.T, shutdownTimeout time.Duration) wsSearch {
	t.Helper()

	logger := zap.NewNop().Sugar()
	addr := reserveAddr(t)

	finder := &wsCancelTrackingFinder{
		started:   make(chan struct{}),
		cancelled: make(chan struct{}),
		allowExit: make(chan struct{}),
	}
	release := sync.OnceFunc(func() { close(finder.allowExit) })
	t.Cleanup(release)

	wsHandler := ws.NewEngineHandler(&staticWSGameCreator{finder: finder}, logger)
	mux := transport.NewRouter(transport.RouterConfig{EngineHandler: wsHandler})
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})

	application := &Application{
		config: config.Config{
			Server: config.ServerConfig{
				Addr:            addr,
				Env:             "test",
				ShutdownTimeout: shutdownTimeout,
			},
		},
		logger:    logger,
		server:    &http.Server{Addr: addr, Handler: mux},
		wsHandler: wsHandler,
	}

	ctx, cancel := context.WithCancel(t.Context())
	t.Cleanup(cancel)
	runErr := make(chan error, 1)
	go func() { runErr <- application.Run(ctx) }()

	waitForServerReady(t, "http://"+addr+"/health")

	wsCtx, wsCancel := context.WithTimeout(t.Context(), 3*time.Second)
	t.Cleanup(wsCancel)

	conn, _, err := websocket.Dial(wsCtx, "ws://"+addr+"/ws/game", nil)
	if err != nil {
		t.Fatalf("websocket.Dial(): unexpected error: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close(websocket.StatusNormalClosure, "") })

	if err := wsjson.Write(wsCtx, conn, ws.ClientMessage{Type: ws.MessageTypeInitGame}); err != nil {
		t.Fatalf("wsjson.Write(init_game): unexpected error: %v", err)
	}
	var ready ws.ServerMessage
	if err := wsjson.Read(wsCtx, conn, &ready); err != nil {
		t.Fatalf("wsjson.Read(ready): unexpected error: %v", err)
	}
	if err := wsjson.Write(wsCtx, conn, ws.ClientMessage{Type: ws.MessageTypeCalculateMove}); err != nil {
		t.Fatalf("wsjson.Write(calculate_move): unexpected error: %v", err)
	}

	select {
	case <-finder.started:
	case <-wsCtx.Done():
		t.Fatalf("timed out waiting for search to start: %v", wsCtx.Err())
	}

	return wsSearch{finder: finder, release: release, cancel: cancel, runErr: runErr}
}

func TestApplication_Run_GracefulShutdown_WaitsForWebSocketSearch(t *testing.T) {
	s := startWebSocketSearch(t, 2*time.Second)

	s.cancel()

	select {
	case <-s.finder.cancelled:
	case <-time.After(3 * time.Second):
		t.Fatalf("application.Run did not cancel WebSocket search")
	}

	select {
	case err := <-s.runErr:
		t.Fatalf("application.Run returned before WebSocket search finished unwinding (err=%v)", err)
	default:
	}

	s.release()

	select {
	case err := <-s.runErr:
		if err != nil {
			t.Fatalf("application.Run(ctx): unexpected error: %v", err)
		}
	case <-time.After(3 * time.Second):
		t.Fatalf("application.Run did not finish within timeout")
	}
}

func TestApplication_Run_WebSocketDrainTimeout(t *testing.T) {
	s := startWebSocketSearch(t, 100*time.Millisecond)

	s.cancel()

	select {
	case err := <-s.runErr:
		if !errors.Is(err, ErrWebSocketDrainTimeout) {
			t.Errorf("application.Run(ctx) error = %v, want %v", err, ErrWebSocketDrainTimeout)
		}
	case <-time.After(2 * time.Second):
		t.Fatalf("application.Run did not return after shutdown timeout")
	}
}
