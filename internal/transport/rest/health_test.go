package rest

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

type fakePinger struct {
	err   error
	block bool
	calls int
}

func (p *fakePinger) PingContext(ctx context.Context) error {
	p.calls++
	if p.block {
		<-ctx.Done()
		return ctx.Err()
	}
	return p.err
}

func TestHealthHandler(t *testing.T) {
	tests := []struct {
		name       string
		path       string
		pingErr    error
		wantCode   int
		wantStatus HealthStatus
		wantPings  int
	}{
		{
			name:       "liveness ignores dependency failure",
			path:       "/healthz",
			pingErr:    errors.New("database down"),
			wantCode:   http.StatusOK,
			wantStatus: HealthStatusOK,
			wantPings:  0,
		},
		{
			name:       "readiness with healthy dependency",
			path:       "/readyz",
			wantCode:   http.StatusOK,
			wantStatus: HealthStatusOK,
			wantPings:  1,
		},
		{
			name:       "readiness with failing dependency",
			path:       "/readyz",
			pingErr:    errors.New("database down"),
			wantCode:   http.StatusServiceUnavailable,
			wantStatus: HealthStatusUnavailable,
			wantPings:  1,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			pinger := &fakePinger{err: tt.pingErr}
			mux := http.NewServeMux()
			NewHealthHandler(pinger, nil).RegisterRoutes(mux)

			req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, tt.path, nil)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)

			if rec.Code != tt.wantCode {
				t.Errorf("GET %s status = %d, want %d", tt.path, rec.Code, tt.wantCode)
			}
			if got := rec.Header().Get("Content-Type"); got != "application/json" {
				t.Errorf("GET %s Content-Type = %q, want %q", tt.path, got, "application/json")
			}

			var resp HealthResponse
			if err := json.NewDecoder(rec.Body).Decode(&resp); err != nil {
				t.Fatalf("failed to decode response body: %v", err)
			}
			if resp.Status != tt.wantStatus {
				t.Errorf("GET %s body status = %q, want %q", tt.path, resp.Status, tt.wantStatus)
			}
			if pinger.calls != tt.wantPings {
				t.Errorf("GET %s PingContext calls = %d, want %d", tt.path, pinger.calls, tt.wantPings)
			}
		})
	}
}

func TestHealthHandler_ReadinessTimeout(t *testing.T) {
	timeout := 10 * time.Millisecond
	handler := NewHealthHandler(&fakePinger{block: true}, nil, WithReadinessTimeout(timeout))

	mux := http.NewServeMux()
	handler.RegisterRoutes(mux)

	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/readyz", nil)
	rec := httptest.NewRecorder()

	done := make(chan struct{})
	go func() {
		defer close(done)
		mux.ServeHTTP(rec, req)
	}()

	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatalf("GET /readyz did not return within %v, want timeout after %v", time.Second, timeout)
	}
	if rec.Code != http.StatusServiceUnavailable {
		t.Errorf("GET /readyz status = %d, want %d", rec.Code, http.StatusServiceUnavailable)
	}
}
