package onnx

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/OKmeray/chess-engine/internal/config"
	ort "github.com/yalue/onnxruntime_go"
)

func TestInitEnvironment_InvalidPath(t *testing.T) {
	if ort.IsInitialized() {
		t.Skip("skipping ONNX initialization error test: environment already initialized")
	}

	badPath := filepath.Join(t.TempDir(), "nonexistent-onnxruntime.dll")
	destroy, err := InitEnvironment(badPath)
	if !errors.Is(err, ErrInitEnvironment) {
		t.Errorf("InitEnvironment(%q) error = %v, wantErr %v", badPath, err, ErrInitEnvironment)
	}
	if destroy != nil {
		t.Errorf("InitEnvironment(%q) destroy = non-nil, want nil", badPath)
	}
}

func TestInitEnvironment_Success(t *testing.T) {
	if testing.Short() {
		t.Skip("skipping ONNX load test in short mode")
	}
	if ort.IsInitialized() {
		t.Skip("skipping ONNX load test: environment already initialized")
	}

	libPath := os.Getenv("ONNX_LIB_PATH")
	if libPath == "" {
		libPath = filepath.Join("..", "..", "..", config.DefaultONNXLibPath())
	}
	if _, err := os.Stat(libPath); err != nil {
		t.Skipf("skipping ONNX load test: %q not found", libPath)
	}

	destroy, err := InitEnvironment(libPath)
	if err != nil {
		t.Fatalf("InitEnvironment(%q): unexpected error: %v", libPath, err)
	}
	if !ort.IsInitialized() {
		t.Errorf("ort.IsInitialized() = false, want true")
	}
	if err := destroy(); err != nil {
		t.Errorf("destroy(): unexpected error: %v", err)
	}
}
