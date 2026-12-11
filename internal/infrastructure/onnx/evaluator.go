package onnx

import (
	"errors"
	"fmt"

	"github.com/OKmeray/chess-engine/internal/domain/engine"
	"github.com/OKmeray/chess-engine/internal/usecase"
	ort "github.com/yalue/onnxruntime_go"
)

type inputLayout int

const (
	layoutTransformer inputLayout = iota
	layoutCNN
)

// Evaluator implements usecase.Evaluator using the ONNX Runtime C-API.
type Evaluator struct {
	session    *ort.DynamicAdvancedSession
	layout     inputLayout
	inputName  string
	policyName string
	valueName  string
}

const (
	numSquares  = 64
	numFeatures = 20
	boardDim    = 8
	policyDim   = 4864
	valueDim    = 1
)

var (
	// ErrNotInitialized indicates the ONNX Runtime environment was not set up before creating an Evaluator.
	ErrNotInitialized = errors.New("ONNX Runtime environment is not initialized")
	// ErrNoInputs indicates the loaded ONNX model does not have any input nodes.
	ErrNoInputs = errors.New("model has no inputs")
	// ErrUnsupportedInputShape indicates the loaded ONNX model input tensor shape is unsupported.
	ErrUnsupportedInputShape = errors.New("unsupported model input shape")
)

// EvaluatorOption configures the underlying ONNX runtime session.
type EvaluatorOption func(*ort.SessionOptions) error

// WithDirectML configures the evaluator to use DirectML hardware acceleration.
func WithDirectML(deviceID int) EvaluatorOption {
	return func(opts *ort.SessionOptions) error {
		// TODO: Implement DirectML provider options
		return nil
	}
}

// WithCUDA configures the evaluator to use NVIDIA CUDA hardware acceleration.
func WithCUDA(deviceID int) EvaluatorOption {
	return func(opts *ort.SessionOptions) error {
		// TODO: Implement CUDA provider options
		return nil
	}
}

// WithCoreML configures the evaluator to use Apple's CoreML hardware acceleration.
func WithCoreML() EvaluatorOption {
	return func(opts *ort.SessionOptions) error {
		// TODO: Implement CoreML provider options
		return nil
	}
}

// NewEvaluator creates a new ONNX session for the given model.
// The caller must ensure the ONNX runtime environment is initialized via
// ort.SetSharedLibraryPath and ort.InitializeEnvironment prior to this call.
// Additional hardware acceleration can be passed via EvaluatorOption.
func NewEvaluator(modelPath string, opts ...EvaluatorOption) (*Evaluator, error) {
	if !ort.IsInitialized() {
		return nil, ErrNotInitialized
	}

	options, err := ort.NewSessionOptions()
	if err != nil {
		return nil, fmt.Errorf("failed to create session options: %w", err)
	}
	defer func() {
		_ = options.Destroy()
	}()

	for _, opt := range opts {
		if err := opt(options); err != nil {
			return nil, fmt.Errorf("failed to apply execution provider: %w", err)
		}
	}

	inputs, _, err := ort.GetInputOutputInfo(modelPath)
	if err != nil {
		return nil, fmt.Errorf("failed to get model info: %w", err)
	}
	if len(inputs) == 0 {
		return nil, ErrNoInputs
	}
	inputName := inputs[0].Name
	layout, err := detectInputLayout(inputs[0].Dimensions)
	if err != nil {
		return nil, err
	}

	session, err := ort.NewDynamicAdvancedSession(
		modelPath,
		[]string{inputName},
		[]string{"policy", "value"},
		options,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create dynamic session: %w", err)
	}

	return &Evaluator{
		session:    session,
		layout:     layout,
		inputName:  inputName,
		policyName: "policy",
		valueName:  "value",
	}, nil
}

func detectInputLayout(dims []int64) (inputLayout, error) {
	if len(dims) == 3 && dims[1] == numSquares && dims[2] == numFeatures {
		return layoutTransformer, nil
	}
	if len(dims) == 4 && dims[1] == numFeatures && dims[2] == boardDim && dims[3] == boardDim {
		return layoutCNN, nil
	}
	return 0, fmt.Errorf("%w: expected [-1 %d %d] or [-1 %d %d %d], got %v",
		ErrUnsupportedInputShape, numSquares, numFeatures, numFeatures, boardDim, boardDim, dims)
}

func (e *Evaluator) inputShape(batchSize int) []int64 {
	if e.layout == layoutCNN {
		return []int64{int64(batchSize), numFeatures, boardDim, boardDim}
	}
	return []int64{int64(batchSize), numSquares, numFeatures}
}

func (e *Evaluator) extractFeatures(pos *engine.Position, out []float32) {
	if e.layout == layoutCNN {
		usecase.ExtractCNNFeatures(pos, out)
		return
	}
	usecase.ExtractTransformerFeatures(pos, out)
}

// Close destroys the ONNX session and frees associated C memory.
func (e *Evaluator) Close() {
	if e.session != nil {
		defer func() {
			_ = e.session.Destroy()
		}()
	}
}

// EvaluateBatch fulfills the usecase.Evaluator interface.
func (e *Evaluator) EvaluateBatch(positions []engine.Position) (policies [][]float32, valueData []float32, err error) {
	batchSize := len(positions)
	if batchSize == 0 {
		return nil, nil, nil
	}

	posSize := numSquares * numFeatures
	inputSize := batchSize * posSize
	inputData := make([]float32, inputSize)

	for i := range batchSize {
		offset := i * posSize
		e.extractFeatures(&positions[i], inputData[offset:offset+posSize])
	}

	inputTensor, err := ort.NewTensor(e.inputShape(batchSize), inputData)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to create input tensor: %w", err)
	}
	defer func() {
		_ = inputTensor.Destroy()
	}()

	policySize := batchSize * policyDim
	policyData := make([]float32, policySize)
	policyShape := []int64{int64(batchSize), policyDim}
	policyTensor, err := ort.NewTensor(policyShape, policyData)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to create policy tensor: %w", err)
	}
	defer func() {
		_ = policyTensor.Destroy()
	}()

	valueSize := batchSize * valueDim
	valueData = make([]float32, valueSize)
	valueShape := []int64{int64(batchSize), valueDim}
	valueTensor, err := ort.NewTensor(valueShape, valueData)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to create value tensor: %w", err)
	}
	defer func() {
		_ = valueTensor.Destroy()
	}()

	err = e.session.Run(
		[]ort.Value{inputTensor},
		[]ort.Value{policyTensor, valueTensor},
	)
	if err != nil {
		return nil, nil, fmt.Errorf("session run failed: %w", err)
	}

	// Reshape output slices
	policies = make([][]float32, batchSize)
	for i := range batchSize {
		policies[i] = policyData[i*policyDim : (i+1)*policyDim]
	}

	return policies, valueData, nil
}
