package usecase

import (
	"context"
	"fmt"

	"github.com/OKmeray/chess-engine/internal/domain"
)

// ModelLister lists stored models with pagination.
type ModelLister interface {
	List(ctx context.Context, limit, offset int) ([]domain.NNModel, int, error)
}

// ModelCatalog lists models and marks which model files are available.
type ModelCatalog struct {
	repo   ModelLister
	exists func(path string) bool
}

// NewModelCatalog creates a catalog that checks model files with exists.
func NewModelCatalog(repo ModelLister, exists func(path string) bool) *ModelCatalog {
	return &ModelCatalog{repo: repo, exists: exists}
}

// List returns a page of models with their availability set.
func (c *ModelCatalog) List(ctx context.Context, limit, offset int) ([]domain.NNModel, int, error) {
	models, total, err := c.repo.List(ctx, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("list models: %w", err)
	}
	for i := range models {
		models[i].Available = c.exists(models[i].Path)
	}
	return models, total, nil
}
