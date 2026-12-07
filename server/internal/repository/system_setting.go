package repository

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"

	"github.com/UmmItKin/cognify/server/internal/models"
)

// SystemSettingRepository handles system settings in MongoDB.
type SystemSettingRepository struct {
	col *mongo.Collection
}

// NewSystemSettingRepository creates a new system setting repository.
func NewSystemSettingRepository(db *mongo.Database) *SystemSettingRepository {
	return &SystemSettingRepository{col: db.Collection("system_settings")}
}

// Get retrieves a setting by key.
func (r *SystemSettingRepository) Get(ctx context.Context, key string) (*models.SystemSetting, error) {
	var setting models.SystemSetting
	err := r.col.FindOne(ctx, bson.M{"key": key}).Decode(&setting)
	if errors.Is(err, mongo.ErrNoDocuments) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &setting, nil
}

// GetValue retrieves just the value by key.
func (r *SystemSettingRepository) GetValue(ctx context.Context, key string) (string, error) {
	setting, err := r.Get(ctx, key)
	if err != nil || setting == nil {
		return "", err
	}
	return setting.Value, nil
}

// Set creates or updates a setting.
func (r *SystemSettingRepository) Set(ctx context.Context, key, value, description string, updatedBy *string) error {
	now := time.Now().UTC()
	update := bson.M{
		"$set": bson.M{
			"value":       value,
			"description": description,
			"updated_by":  updatedBy,
			"updated_at":  now,
		},
		"$setOnInsert": bson.M{
			"_id":        uuid.NewString(),
			"key":        key,
			"created_at": now,
		},
	}
	_, err := r.col.UpdateOne(ctx, bson.M{"key": key}, update, options.UpdateOne().SetUpsert(true))
	return err
}

// Delete removes a setting by key.
func (r *SystemSettingRepository) Delete(ctx context.Context, key string) error {
	_, err := r.col.DeleteOne(ctx, bson.M{"key": key})
	return err
}

// GetAll retrieves all settings sorted by key.
func (r *SystemSettingRepository) GetAll(ctx context.Context) ([]models.SystemSetting, error) {
	cursor, err := r.col.Find(ctx, bson.M{}, options.Find().SetSort(bson.D{{Key: "key", Value: 1}}))
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var settings []models.SystemSetting
	if err := cursor.All(ctx, &settings); err != nil {
		return nil, err
	}
	return settings, nil
}

// GetLLMConfig retrieves the LLM configuration for the active provider.
func (r *SystemSettingRepository) GetLLMConfig(ctx context.Context) (provider string, apiKey string, model string, baseURL string, err error) {
	provider, err = r.GetValue(ctx, models.SettingKeyActiveLLMProvider)
	if err != nil {
		return "", "", "", "", err
	}
	if provider == "" {
		provider = "agy" // Default to local agy acp
	}

	switch provider {
	case "agy":
		model = "agy-acp"
		baseURL = "local://agy-acp"
	case "grok":
		apiKey, _ = r.GetValue(ctx, models.SettingKeyGrokAPIKey)
		model, _ = r.GetValue(ctx, models.SettingKeyGrokModel)
		baseURL = "https://api.x.ai/v1"
		if model == "" {
			model = "grok-3-latest"
		}
	case "perplexity":
		apiKey, _ = r.GetValue(ctx, models.SettingKeyPerplexityAPIKey)
		model, _ = r.GetValue(ctx, models.SettingKeyPerplexityModel)
		baseURL = "https://api.perplexity.ai"
		if model == "" {
			model = "sonar"
		}
	}

	return provider, apiKey, model, baseURL, nil
}
