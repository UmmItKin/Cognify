package models

import "time"

// DocumentHistory represents a document processing history entry
type DocumentHistory struct {
	ID              string    `json:"id"`
	UserID          string    `json:"user_id"`
	Mode            string    `json:"mode" validate:"required"` // normal, academic, grammar-fix, etc.
	InputText       string    `json:"input_text"`
	OutputText      string    `json:"output_text"`
	WordCountBefore int       `json:"word_count_before"`
	WordCountAfter  int       `json:"word_count_after"`
	CreatedAt       time.Time `json:"created_at"`
}

// CreateHistoryRequest represents the request to save history
type CreateHistoryRequest struct {
	Mode            string `json:"mode" validate:"required"`
	InputText       string `json:"input_text"`
	OutputText      string `json:"output_text"`
	WordCountBefore int    `json:"word_count_before"`
	WordCountAfter  int    `json:"word_count_after"`
}
