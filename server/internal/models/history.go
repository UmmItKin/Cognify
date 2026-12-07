package models

import (
	"time"

	"github.com/UmmItKin/cognify/server/internal/acp"
)

// HistoryEntry records a single document-processing run in MongoDB.
type HistoryEntry struct {
	ID         string          `json:"id" bson:"_id"`
	UserID     string          `json:"user_id" bson:"user_id"`
	Mode       string          `json:"mode" bson:"mode"`
	InputText  string          `json:"input_text" bson:"input_text"`
	OutputText string          `json:"output_text" bson:"output_text"`
	Provider   string          `json:"provider" bson:"provider"`
	Usage      *acp.UsageStats `json:"usage,omitempty" bson:"usage,omitempty"`
	CreatedAt  time.Time       `json:"created_at" bson:"created_at"`
}
