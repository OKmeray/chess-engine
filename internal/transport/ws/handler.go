package ws

import (
	"context"
	"net/http"
	"sync"
	"sync/atomic"

	"github.com/coder/websocket"
	"go.uber.org/zap"

	"github.com/OKmeray/chess-engine/internal/usecase"
)

// GameCreator instantiates a MoveFinder per connection.
type GameCreator interface {
	CreateGame(ctx context.Context, engineType usecase.EngineType, botID int) (usecase.MoveFinder, error)
}

// EngineHandler handles WebSocket upgrades and client routing.
type EngineHandler struct {
	creator        GameCreator
	logger         *zap.SugaredLogger
	originPatterns []string

	mu             sync.RWMutex
	wg             sync.WaitGroup
	nextConnID     atomic.Uint64
	draining       bool
	shutdownCtx    context.Context
	shutdownCancel context.CancelFunc
}

// NewEngineHandler initializes the EngineHandler.
func NewEngineHandler(creator GameCreator, logger *zap.SugaredLogger, originPatterns ...string) *EngineHandler {
	if logger == nil {
		logger = zap.NewNop().Sugar()
	}
	patterns := originPatterns
	if len(patterns) == 0 {
		patterns = []string{"localhost:*", "127.0.0.1:*"}
	}
	shutdownCtx, shutdownCancel := context.WithCancel(context.Background())

	return &EngineHandler{
		creator:        creator,
		logger:         logger,
		originPatterns: patterns,
		shutdownCtx:    shutdownCtx,
		shutdownCancel: shutdownCancel,
	}
}

// RegisterRoutes registers the WebSocket endpoints with the provided HTTP router.
func (h *EngineHandler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("/ws/game", h.ServeWS)
}

// ServeWS upgrades the HTTP connection and begins client processing.
func (h *EngineHandler) ServeWS(w http.ResponseWriter, r *http.Request) {
	if h == nil || h.creator == nil {
		if h != nil && h.logger != nil {
			h.logger.Error("game creator is not configured")
		}
		http.Error(w, ErrCreatorNotConfigured.Error(), http.StatusInternalServerError)
		return
	}

	h.mu.RLock()
	if h.draining {
		h.mu.RUnlock()
		http.Error(w, ErrServerShuttingDown.Error(), http.StatusServiceUnavailable)
		return
	}
	h.wg.Add(1)
	shutdownCtx := h.shutdownCtx
	h.mu.RUnlock()
	defer h.wg.Done()

	connLogger := h.logger.With(
		"conn_id", h.nextConnID.Add(1),
		"remote_addr", r.RemoteAddr,
	)
	connLogger.Info("incoming websocket connection")

	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		OriginPatterns: h.originPatterns,
	})
	if err != nil {
		connLogger.Errorw("failed to upgrade connection", "error", err)
		return
	}

	connCtx, cancel := context.WithCancel(r.Context())
	defer cancel()
	if shutdownCtx != nil {
		stop := context.AfterFunc(shutdownCtx, cancel)
		defer stop()
	}

	client := NewClient(conn, h.creator, connLogger)
	client.Listen(connCtx)
}

// Shutdown cancels active WebSocket sessions and waits for all handlers to exit.
func (h *EngineHandler) Shutdown() {
	if h == nil {
		return
	}

	h.mu.Lock()
	if h.draining {
		h.mu.Unlock()
		h.wg.Wait()
		return
	}
	h.draining = true
	if h.shutdownCancel != nil {
		h.shutdownCancel()
	}
	h.mu.Unlock()

	h.wg.Wait()
}
