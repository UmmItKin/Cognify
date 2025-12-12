package models

import (
	"github.com/google/uuid"
	"time"
)

// ExamStats represents overall performance for an exam attempt
type ExamStats struct {
	ID             uuid.UUID `json:"id" db:"id"`
	UserID         uuid.UUID `json:"user_id" db:"user_id"`
	PaperID        uuid.UUID `json:"paper_id" db:"paper_id"`
	TotalQuestions int       `json:"total_questions" db:"total_questions"`
	Answered       int       `json:"answered" db:"answered"`
	Correct        int       `json:"correct" db:"correct"`
	Wrong          int       `json:"wrong" db:"wrong"`
	TotalMarks     int       `json:"total_marks" db:"total_marks"`
	EarnedMarks    int       `json:"earned_marks" db:"earned_marks"`
	Percentage     *float64  `json:"percentage" db:"percentage"`
	CompletedAt    time.Time `json:"completed_at" db:"completed_at"`
	CreatedAt      time.Time `json:"created_at" db:"created_at"`

	// Nested details (not in DB)
	Questions []*ExamQuestionStats `json:"questions,omitempty"`
}

// ExamQuestionStats represents performance for a single question
type ExamQuestionStats struct {
	ID              uuid.UUID `json:"id" db:"id"`
	ExamStatsID     uuid.UUID `json:"exam_stats_id" db:"exam_stats_id"`
	QuestionID      uuid.UUID `json:"question_id" db:"question_id"`
	QuestionNumber  int       `json:"question_number" db:"question_number"`
	SectionTitle    string    `json:"section_title" db:"section_title"`
	IsAnswered      bool      `json:"is_answered" db:"is_answered"`
	IsCorrect       *bool     `json:"is_correct" db:"is_correct"`
	AIScore         *int      `json:"ai_score" db:"ai_score"`
	Marks           int       `json:"marks" db:"marks"`
	EarnedMarks     int       `json:"earned_marks" db:"earned_marks"`
	CreatedAt       time.Time `json:"created_at" db:"created_at"`
}

// CreateExamStatsRequest for API
type CreateExamStatsRequest struct {
	PaperID        uuid.UUID                     `json:"paper_id"`
	TotalQuestions int                           `json:"total_questions"`
	Answered       int                           `json:"answered"`
	Correct        int                           `json:"correct"`
	Wrong          int                           `json:"wrong"`
	TotalMarks     int                           `json:"total_marks"`
	EarnedMarks    int                           `json:"earned_marks"`
	Percentage     *float64                      `json:"percentage"`
	Questions      []*CreateQuestionStatsRequest `json:"questions"`
}

type CreateQuestionStatsRequest struct {
	QuestionID     uuid.UUID `json:"question_id"`
	QuestionNumber int       `json:"question_number"`
	SectionTitle   string    `json:"section_title"`
	IsAnswered     bool      `json:"is_answered"`
	IsCorrect      *bool     `json:"is_correct"`
	AIScore        *int      `json:"ai_score"`
	Marks          int       `json:"marks"`
	EarnedMarks    int       `json:"earned_marks"`
}
