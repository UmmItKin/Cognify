package repository

import (
	"context"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ExamPaperSet represents a complete exam paper
type ExamPaperSet struct {
	ID             uuid.UUID     `json:"id"`
	UserID         uuid.UUID     `json:"user_id"`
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
	ID               uuid.UUID      `json:"id"`
	PaperID          uuid.UUID      `json:"paper_id"`
	Title            string         `json:"title"`
	Description      string         `json:"description,omitempty"`
	MarksPerQuestion int            `json:"marks_per_question"`
	Position         int            `json:"position"`
	CreatedAt        time.Time      `json:"created_at"`
	Questions        []ExamQuestion `json:"questions,omitempty"`
}

// ExamQuestion represents a single question
type ExamQuestion struct {
	ID           uuid.UUID       `json:"id"`
	SectionID    uuid.UUID       `json:"section_id"`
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

// ExamPaperRepository handles exam paper database operations
type ExamPaperRepository struct {
	pool *pgxpool.Pool
}

// NewExamPaperRepository creates a new exam paper repository
func NewExamPaperRepository(pool *pgxpool.Pool) *ExamPaperRepository {
	return &ExamPaperRepository{pool: pool}
}

// CreatePaper creates a new exam paper with sections and questions
func (r *ExamPaperRepository) CreatePaper(ctx context.Context, paper *ExamPaperSet) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Calculate total questions
	totalQuestions := 0
	for _, section := range paper.Sections {
		totalQuestions += len(section.Questions)
	}
	paper.TotalQuestions = totalQuestions

	// Insert the paper
	err = tx.QueryRow(ctx, `
		INSERT INTO exam_paper_sets (user_id, title, subject, duration, total_marks, difficulty, source_type, source_name, total_questions)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING id, created_at
	`, paper.UserID, paper.Title, paper.Subject, paper.Duration, paper.TotalMarks, paper.Difficulty, paper.SourceType, paper.SourceName, paper.TotalQuestions).Scan(
		&paper.ID, &paper.CreatedAt,
	)
	if err != nil {
		return err
	}

	// Insert sections and questions
	for i := range paper.Sections {
		section := &paper.Sections[i]
		section.PaperID = paper.ID
		section.Position = i

		err = tx.QueryRow(ctx, `
			INSERT INTO exam_sections (paper_id, title, description, marks_per_question, position)
			VALUES ($1, $2, $3, $4, $5)
			RETURNING id, created_at
		`, section.PaperID, section.Title, section.Description, section.MarksPerQuestion, section.Position).Scan(
			&section.ID, &section.CreatedAt,
		)
		if err != nil {
			return err
		}

		// Insert questions
		for j := range section.Questions {
			q := &section.Questions[j]
			q.SectionID = section.ID
			q.Position = j

			err = tx.QueryRow(ctx, `
				INSERT INTO exam_questions (section_id, question_type, question, options, answer, explanation, hint, key_points, rubric, position)
				VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
				RETURNING id, created_at
			`, q.SectionID, q.QuestionType, q.Question, q.Options, q.Answer, q.Explanation, q.Hint, q.KeyPoints, q.Rubric, q.Position).Scan(
				&q.ID, &q.CreatedAt,
			)
			if err != nil {
				return err
			}
		}
	}

	return tx.Commit(ctx)
}

// GetPaperByID retrieves an exam paper with all sections and questions
func (r *ExamPaperRepository) GetPaperByID(ctx context.Context, paperID, userID uuid.UUID) (*ExamPaperSet, error) {
	paper := &ExamPaperSet{}

	// Get the paper
	err := r.pool.QueryRow(ctx, `
		SELECT id, user_id, title, subject, duration, total_marks, difficulty, source_type, source_name, total_questions, created_at
		FROM exam_paper_sets
		WHERE id = $1 AND user_id = $2
	`, paperID, userID).Scan(
		&paper.ID, &paper.UserID, &paper.Title, &paper.Subject, &paper.Duration,
		&paper.TotalMarks, &paper.Difficulty, &paper.SourceType, &paper.SourceName,
		&paper.TotalQuestions, &paper.CreatedAt,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	// Get sections
	sectionRows, err := r.pool.Query(ctx, `
		SELECT id, paper_id, title, description, marks_per_question, position, created_at
		FROM exam_sections
		WHERE paper_id = $1
		ORDER BY position
	`, paperID)
	if err != nil {
		return nil, err
	}
	defer sectionRows.Close()

	for sectionRows.Next() {
		var section ExamSection
		err := sectionRows.Scan(
			&section.ID, &section.PaperID, &section.Title, &section.Description,
			&section.MarksPerQuestion, &section.Position, &section.CreatedAt,
		)
		if err != nil {
			return nil, err
		}
		paper.Sections = append(paper.Sections, section)
	}

	// Get questions for each section
	for i := range paper.Sections {
		section := &paper.Sections[i]

		questionRows, err := r.pool.Query(ctx, `
			SELECT id, section_id, question_type, question, options, answer, explanation, key_points, rubric, position, created_at, hint
			FROM exam_questions
			WHERE section_id = $1
			ORDER BY position
		`, section.ID)
		if err != nil {
			return nil, err
		}

		for questionRows.Next() {
			var q ExamQuestion
			err := questionRows.Scan(
				&q.ID, &q.SectionID, &q.QuestionType, &q.Question, &q.Options,
				&q.Answer, &q.Explanation, &q.KeyPoints, &q.Rubric, &q.Position, &q.CreatedAt, &q.Hint,
			)
			if err != nil {
				questionRows.Close()
				return nil, err
			}
			section.Questions = append(section.Questions, q)
		}
		questionRows.Close()
	}

	return paper, nil
}

// GetPapersByUserID retrieves all exam papers for a user (without questions)
func (r *ExamPaperRepository) GetPapersByUserID(ctx context.Context, userID uuid.UUID, limit, offset int) ([]ExamPaperSet, int, error) {
	// Get total count
	var total int
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM exam_paper_sets WHERE user_id = $1
	`, userID).Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	// Get papers
	rows, err := r.pool.Query(ctx, `
		SELECT id, user_id, title, subject, duration, total_marks, difficulty, source_type, source_name, total_questions, created_at
		FROM exam_paper_sets
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT $2 OFFSET $3
	`, userID, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var papers []ExamPaperSet
	for rows.Next() {
		var paper ExamPaperSet
		err := rows.Scan(
			&paper.ID, &paper.UserID, &paper.Title, &paper.Subject, &paper.Duration,
			&paper.TotalMarks, &paper.Difficulty, &paper.SourceType, &paper.SourceName,
			&paper.TotalQuestions, &paper.CreatedAt,
		)
		if err != nil {
			return nil, 0, err
		}
		papers = append(papers, paper)
	}

	return papers, total, nil
}

// DeletePaper deletes an exam paper (cascades to sections and questions)
func (r *ExamPaperRepository) DeletePaper(ctx context.Context, paperID, userID uuid.UUID) error {
	result, err := r.pool.Exec(ctx, `
		DELETE FROM exam_paper_sets
		WHERE id = $1 AND user_id = $2
	`, paperID, userID)
	if err != nil {
		return err
	}

	if result.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}

	return nil
}
