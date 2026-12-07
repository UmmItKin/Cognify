package repository

import (
	"context"
	"errors"
	"time"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"

	"github.com/UmmItKin/cognify/server/internal/models"
)

// PracticeRepository persists each user's Code Practice workspace in MongoDB.
type PracticeRepository struct {
	col *mongo.Collection
}

// NewPracticeRepository creates a new PracticeRepository.
func NewPracticeRepository(db *mongo.Database) *PracticeRepository {
	return &PracticeRepository{col: db.Collection("practice_workspaces")}
}

// GetByUser returns the user's saved workspace, or an empty workspace if none exists.
func (r *PracticeRepository) GetByUser(ctx context.Context, userID string) (*models.PracticeWorkspace, error) {
	var ws models.PracticeWorkspace
	err := r.col.FindOne(ctx, bson.M{"_id": userID}).Decode(&ws)
	if errors.Is(err, mongo.ErrNoDocuments) {
		return &models.PracticeWorkspace{
			UserID:       userID,
			Sources:      []models.PracticeSource{},
			Messages:     []models.PracticeMessage{},
			SelectedLang: "javascript",
		}, nil
	}
	if err != nil {
		return nil, err
	}
	return &ws, nil
}

// Upsert saves or replaces the user's workspace snapshot.
func (r *PracticeRepository) Upsert(ctx context.Context, ws *models.PracticeWorkspace) error {
	ws.UpdatedAt = time.Now().UTC()
	_, err := r.col.ReplaceOne(ctx, bson.M{"_id": ws.UserID}, ws, options.Replace().SetUpsert(true))
	return err
}
