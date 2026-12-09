package rest

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"go.uber.org/zap"
)

const defaultReadinessTimeout = 2 * time.Second

// HealthStatus is the reported state of the service.
type HealthStatus string

// Health status values.
const (
	HealthStatusOK          HealthStatus = "ok"
	HealthStatusUnavailable HealthStatus = "unavailable"
)

// Pinger reports whether a downstream dependency is reachable.
type Pinger interface {
	PingContext(ctx context.Context) error
}

// HealthResponse is the JSON body returned by the health endpoints.
type HealthResponse struct {
	Status HealthStatus `json:"status"`
}

// HealthHandler serves liveness and readiness endpoints.
type HealthHandler struct {
	db      Pinger
	timeout time.Duration
	logger  *zap.SugaredLogger
}

// HealthOption configures a HealthHandler.
type HealthOption func(*HealthHandler)

// WithReadinessTimeout sets the maximum duration of the readiness dependency check.
func WithReadinessTimeout(d time.Duration) HealthOption {
	return func(h *HealthHandler) {
		h.timeout = d
	}
}

// NewHealthHandler creates a HealthHandler that checks the given dependency on readiness probes.
func NewHealthHandler(db Pinger, logger *zap.SugaredLogger, opts ...HealthOption) *HealthHandler {
	if logger == nil {
		logger = zap.NewNop().Sugar()
	}
	h := &HealthHandler{
		db:      db,
		timeout: defaultReadinessTimeout,
		logger:  logger,
	}
	for _, opt := range opts {
		opt(h)
	}
	return h
}

// RegisterRoutes mounts the probe endpoints on the provided multiplexer.
func (h *HealthHandler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /healthz", h.live)
	mux.HandleFunc("GET /readyz", h.ready)
}

func (h *HealthHandler) live(w http.ResponseWriter, _ *http.Request) {
	h.writeStatus(w, http.StatusOK, HealthStatusOK)
}

func (h *HealthHandler) ready(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), h.timeout)
	defer cancel()

	if err := h.db.PingContext(ctx); err != nil {
		h.logger.Warnw("readiness check failed", "error", err)
		h.writeStatus(w, http.StatusServiceUnavailable, HealthStatusUnavailable)
		return
	}
	h.writeStatus(w, http.StatusOK, HealthStatusOK)
}

func (h *HealthHandler) writeStatus(w http.ResponseWriter, code int, status HealthStatus) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	if err := json.NewEncoder(w).Encode(HealthResponse{Status: status}); err != nil {
		h.logger.Errorw("failed to encode health response", "error", err)
	}
}
