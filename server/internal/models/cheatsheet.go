package models

import (
	"database/sql/driver"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
)

// CheatsheetSection represents a section in a cheatsheet
type CheatsheetSection struct {
	ID           string                  `json:"id"`
	Title        string                  `json:"title"`
	Subsections  []CheatsheetSubsection  `json:"subsections"`
}

// CheatsheetSubsection represents a subsection within a section
type CheatsheetSubsection struct {
	ID        string                `json:"id"`
	Title     string                `json:"title"`
	Content   string                `json:"content"`
	KeyTerms  []string              `json:"keyTerms,omitempty"`
	MemoryAid string                `json:"memoryAid,omitempty"`
	Examples  []CheatsheetExample   `json:"examples,omitempty"`
}

// CheatsheetExample represents an example within a subsection
type CheatsheetExample struct {
	Title   string `json:"title"`
	Content string `json:"content"`
}

// CheatsheetQuickReference represents the quick reference section
type CheatsheetQuickReference struct {
	Formulas   []string `json:"formulas,omitempty"`
	Definitions []string `json:"definitions,omitempty"`
	Mnemonics  []string `json:"mnemonics,omitempty"`
}

// CheatsheetContent represents the full content structure
type CheatsheetContent struct {
	Sections        []CheatsheetSection      `json:"sections"`
	QuickReference  *CheatsheetQuickReference `json:"quickReference,omitempty"`
}

// Cheatsheet represents a cheatsheet record in the database
type Cheatsheet struct {
	ID         uuid.UUID          `json:"id"`
	UserID     uuid.UUID          `json:"user_id"`
	Title      string             `json:"title"`
	Subject    *string            `json:"subject"`
	SourceType string             `json:"source_type"` // 'pdf', 'text'
	SourceName *string            `json:"source_name"`
	Content    CheatsheetContent  `json:"content"`
	CreatedAt  time.Time          `json:"created_at"`
	UpdatedAt  time.Time          `json:"updated_at"`
}

// Scan implements sql.Scanner interface for CheatsheetContent
func (cc *CheatsheetContent) Scan(value interface{}) error {
	bytes, ok := value.([]byte)
	if !ok {
		return errors.New("type assertion failed")
	}
	return json.Unmarshal(bytes, &cc)
}

// Value implements driver.Valuer interface for CheatsheetContent
func (cc CheatsheetContent) Value() (driver.Value, error) {
	return json.Marshal(cc)
}

// CreateCheatsheetRequest represents the request to create a cheatsheet
type CreateCheatsheetRequest struct {
	Title      string             `json:"title" validate:"required,max=255"`
	Subject    *string            `json:"subject" validate:"omitempty,max=100"`
	SourceType string             `json:"source_type" validate:"required,oneof=pdf text"`
	SourceName *string            `json:"source_name" validate:"omitempty,max=255"`
	Content    CheatsheetContent  `json:"content" validate:"required"`
}

// UpdateCheatsheetRequest represents the request to update a cheatsheet
type UpdateCheatsheetRequest struct {
	Title   *string            `json:"title" validate:"omitempty,max=255"`
	Subject *string            `json:"subject" validate:"omitempty,max=100"`
	Content *CheatsheetContent `json:"content" validate:"omitempty"`
}
