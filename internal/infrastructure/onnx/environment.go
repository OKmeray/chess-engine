package onnx

import (
	"fmt"
	"path/filepath"

	ort "github.com/yalue/onnxruntime_go"
)

// InitEnvironment loads the ONNX Runtime shared library and initializes the process-global environment.
func InitEnvironment(libPath string) (destroy func() error, err error) {
	absLibPath, err := filepath.Abs(libPath)
	if err != nil {
		return nil, fmt.Errorf("%w: resolve path %q: %w", ErrInitEnvironment, libPath, err)
	}
	ort.SetSharedLibraryPath(absLibPath)
	if err := ort.InitializeEnvironment(); err != nil {
		return nil, fmt.Errorf("%w: %w", ErrInitEnvironment, err)
	}
	return ort.DestroyEnvironment, nil
}
