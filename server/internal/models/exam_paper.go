package models

import (
	"encoding/json"
	"time"
)

// ExamPaperSet represents a complete exam paper
type ExamPaperSet struct {
	ID             string        `json:"id"`
	UserID         string        `json:"user_id"`
	Title          string        `json:"title"`
	Subject        string        `json:"subject,omitempty"`
	Duration       string        `json:"duration,omitempty"`
	TotalMarks     int           `json:"total_marks"`
	Difficulty     string        `json:"difficulty,omitempty"`
	SourceType     string        `json:"source_type,omitempty"`
	SourceName     string        `json:"source_name,omitempty"`
	TotalQuestions int           `json:"total_questions"`
	CreatedAt      time.Time     `json:"created_at"`
	Sections       []ExamSection `json:"sections,omitempty"`
}

// ExamSection represents a section in an exam paper
type ExamSection struct {
	ID               string         `json:"id"`
	PaperID          string         `json:"paper_id"`
	Title            string         `json:"title"`
	Description      string         `json:"description,omitempty"`
	MarksPerQuestion int            `json:"marks_per_question"`
	Position         int            `json:"position"`
	CreatedAt        time.Time      `json:"created_at"`
	Questions        []ExamQuestion `json:"questions,omitempty"`
}

// ExamQuestion represents a single question
type ExamQuestion struct {
	ID           string          `json:"id"`
	SectionID    string          `json:"section_id"`
	QuestionType string          `json:"type"`
	Question     string          `json:"question"`
	Options      json.RawMessage `json:"options,omitempty"`
	Answer       string          `json:"answer"`
	Explanation  *string         `json:"explanation,omitempty"`
	Hint         *string         `json:"hint,omitempty"`
	KeyPoints    json.RawMessage `json:"key_points,omitempty"`
	Rubric       json.RawMessage `json:"rubric,omitempty"`
	Position     int             `json:"position"`
	CreatedAt    time.Time       `json:"created_at"`
}
