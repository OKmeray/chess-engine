package usecase

import (
	"context"
	"errors"
	"testing"

	"github.com/OKmeray/chess-engine/internal/domain"
)

type stubLister struct {
	models []domain.NNModel
	total  int
	err    error
}

func (s stubLister) List(_ context.Context, _, _ int) ([]domain.NNModel, int, error) {
	return s.models, s.total, s.err
}

func TestModelCatalog_List_SetsAvailability(t *testing.T) {
	repo := stubLister{
		models: []domain.NNModel{
			{ID: 1, Path: "models/present.onnx"},
			{ID: 2, Path: "models/missing.onnx"},
		},
		total: 7,
	}
	exists := func(path string) bool { return path == "models/present.onnx" }

	models, total, err := NewModelCatalog(repo, exists).List(context.Background(), 10, 0)
	if err != nil {
		t.Fatalf("List(10, 0): unexpected error: %v", err)
	}
	if total != 7 {
		t.Errorf("List(10, 0) total = %d, want %d", total, 7)
	}
	if len(models) != 2 {
		t.Fatalf("Len: got %d, want %d", len(models), 2)
	}
	want := map[int]bool{1: true, 2: false}
	for _, m := range models {
		if m.Available != want[m.ID] {
			t.Errorf("model %d Available = %v, want %v", m.ID, m.Available, want[m.ID])
		}
	}
}

func TestModelCatalog_List_WrapsRepositoryError(t *testing.T) {
	errDB := errors.New("db down")
	exists := func(string) bool { return true }

	_, _, err := NewModelCatalog(stubLister{err: errDB}, exists).List(context.Background(), 10, 0)
	if !errors.Is(err, errDB) {
		t.Errorf("List(10, 0) error = %v, wantErr %v", err, errDB)
	}
}
