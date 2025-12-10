package models

import "time"

// FlashcardSet represents a set of flashcards
type FlashcardSet struct {
	ID         string      `json:"id"`
	UserID     string      `json:"user_id"`
	Title      string      `json:"title" validate:"required,max=255"`
	SourceType string      `json:"source_type"` // pdf, text, url
	SourceName string      `json:"source_name"`
	Difficulty string      `json:"difficulty"`
	TotalCards int         `json:"total_cards"`
	Flashcards []Flashcard `json:"flashcards,omitempty"`
	CreatedAt  time.Time   `json:"created_at"`
}

// Flashcard represents a single flashcard
type Flashcard struct {
	ID         string    `json:"id"`
	SetID      string    `json:"set_id"`
	Front      string    `json:"front" validate:"required"`
	Back       string    `json:"back" validate:"required"`
	Hint       *string   `json:"hint,omitempty"`
	Category   *string   `json:"category,omitempty"`
	OrderIndex int       `json:"order_index"`
	CreatedAt  time.Time `json:"created_at"`
}

// CreateFlashcardSetRequest represents the request to create a flashcard set
type CreateFlashcardSetRequest struct {
	Title      string                    `json:"title" validate:"required,max=255"`
	SourceType string                    `json:"source_type"`
	SourceName string                    `json:"source_name"`
	Difficulty string                    `json:"difficulty"`
	Flashcards []CreateFlashcardRequest  `json:"flashcards" validate:"required,min=1,dive"`
}

// CreateFlashcardRequest represents the request to create a single flashcard
type CreateFlashcardRequest struct {
	Front    string  `json:"front" validate:"required"`
	Back     string  `json:"back" validate:"required"`
	Hint     *string `json:"hint"`
	Category *string `json:"category"`
}
