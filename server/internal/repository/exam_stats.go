package repository

import (
	"context"
	"errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/UmmItKin/humanizeAI/server/internal/models"
	"time"
)

type ExamStatsRepository struct {
	db *pgxpool.Pool
}

func NewExamStatsRepository(db *pgxpool.Pool) *ExamStatsRepository {
	return &ExamStatsRepository{db: db}
}

// CreateExamStats saves exam stats and question details to database
func (r *ExamStatsRepository) CreateExamStats(ctx context.Context, userID uuid.UUID, req *models.CreateExamStatsRequest) (*models.ExamStats, error) {
	tx, err := r.db.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	// Create exam_stats record
	statsID := uuid.New()
	var createdAt time.Time
	err = tx.QueryRow(ctx,
		`INSERT INTO exam_stats 
		(id, user_id, paper_id, total_questions, answered, correct, wrong, total_marks, earned_marks, percentage, completed_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		RETURNING id, created_at`,
		statsID, userID, req.PaperID, req.TotalQuestions, req.Answered, req.Correct, req.Wrong,
		req.TotalMarks, req.EarnedMarks, req.Percentage, time.Now(),
	).Scan(&statsID, &createdAt)
	if err != nil {
		return nil, err
	}

	// Insert question stats
	batch := &pgx.Batch{}
	for _, q := range req.Questions {
		batch.Queue(
			`INSERT INTO exam_question_stats 
			(exam_stats_id, question_id, question_number, section_title, is_answered, is_correct, ai_score, marks, earned_marks)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
			statsID, q.QuestionID, q.QuestionNumber, q.SectionTitle, q.IsAnswered, q.IsCorrect, q.AIScore, q.Marks, q.EarnedMarks,
		)
	}

	br := tx.SendBatch(ctx, batch)
	for range req.Questions {
		_, err = br.Exec()
		if err != nil {
			_ = br.Close()
			return nil, err
		}
	}
	if err := br.Close(); err != nil {
		return nil, err
	}

	if err = tx.Commit(ctx); err != nil {
		return nil, err
	}

	// Fetch and return the created stats
	return r.GetExamStats(ctx, statsID)
}

// GetExamStats retrieves exam stats with all question details
func (r *ExamStatsRepository) GetExamStats(ctx context.Context, statsID uuid.UUID) (*models.ExamStats, error) {
	stats := &models.ExamStats{}

	err := r.db.QueryRow(ctx,
		`SELECT id, user_id, paper_id, total_questions, answered, correct, wrong, total_marks, earned_marks, percentage, completed_at, created_at
		FROM exam_stats WHERE id = $1`,
		statsID,
	).Scan(&stats.ID, &stats.UserID, &stats.PaperID, &stats.TotalQuestions, &stats.Answered, &stats.Correct, &stats.Wrong, &stats.TotalMarks, &stats.EarnedMarks, &stats.Percentage, &stats.CompletedAt, &stats.CreatedAt)

	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("exam stats not found")
		}
		return nil, err
	}

	// Fetch question stats
	rows, err := r.db.Query(ctx,
		`SELECT id, exam_stats_id, question_id, question_number, section_title, is_answered, is_correct, ai_score, marks, earned_marks, created_at
		FROM exam_question_stats WHERE exam_stats_id = $1 ORDER BY question_number ASC`,
		statsID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	questions := []*models.ExamQuestionStats{}
	for rows.Next() {
		q := &models.ExamQuestionStats{}
		err := rows.Scan(&q.ID, &q.ExamStatsID, &q.QuestionID, &q.QuestionNumber, &q.SectionTitle, &q.IsAnswered, &q.IsCorrect, &q.AIScore, &q.Marks, &q.EarnedMarks, &q.CreatedAt)
		if err != nil {
			return nil, err
		}
		questions = append(questions, q)
	}

	stats.Questions = questions
	return stats, nil
}

// GetExamStatsByPaper retrieves all stats for a user's attempt on a specific paper
func (r *ExamStatsRepository) GetExamStatsByPaper(ctx context.Context, userID, paperID uuid.UUID) ([]*models.ExamStats, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id, user_id, paper_id, total_questions, answered, correct, wrong, total_marks, earned_marks, percentage, completed_at, created_at
		FROM exam_stats WHERE user_id = $1 AND paper_id = $2 ORDER BY completed_at DESC`,
		userID, paperID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var stats []*models.ExamStats
	for rows.Next() {
		s := &models.ExamStats{}
		err := rows.Scan(&s.ID, &s.UserID, &s.PaperID, &s.TotalQuestions, &s.Answered, &s.Correct, &s.Wrong, &s.TotalMarks, &s.EarnedMarks, &s.Percentage, &s.CompletedAt, &s.CreatedAt)
		if err != nil {
			return nil, err
		}
		stats = append(stats, s)
	}

	return stats, nil
}

// GetExamStatsForUser retrieves all exam stats for a user
func (r *ExamStatsRepository) GetExamStatsForUser(ctx context.Context, userID uuid.UUID) ([]*models.ExamStats, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id, user_id, paper_id, total_questions, answered, correct, wrong, total_marks, earned_marks, percentage, completed_at, created_at
		FROM exam_stats WHERE user_id = $1 ORDER BY completed_at DESC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var stats []*models.ExamStats
	for rows.Next() {
		s := &models.ExamStats{}
		err := rows.Scan(&s.ID, &s.UserID, &s.PaperID, &s.TotalQuestions, &s.Answered, &s.Correct, &s.Wrong, &s.TotalMarks, &s.EarnedMarks, &s.Percentage, &s.CompletedAt, &s.CreatedAt)
		if err != nil {
			return nil, err
		}
		stats = append(stats, s)
	}

	return stats, nil
}

// GetWrongQuestionsForSupplements retrieves questions user answered incorrectly
func (r *ExamStatsRepository) GetWrongQuestionsForSupplements(ctx context.Context, statsID uuid.UUID) ([]*models.ExamQuestionStats, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id, exam_stats_id, question_id, question_number, section_title, is_answered, is_correct, ai_score, marks, earned_marks, created_at
		FROM exam_question_stats WHERE exam_stats_id = $1 AND is_correct = false ORDER BY question_number ASC`,
		statsID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var questions []*models.ExamQuestionStats
	for rows.Next() {
		q := &models.ExamQuestionStats{}
		err := rows.Scan(&q.ID, &q.ExamStatsID, &q.QuestionID, &q.QuestionNumber, &q.SectionTitle, &q.IsAnswered, &q.IsCorrect, &q.AIScore, &q.Marks, &q.EarnedMarks, &q.CreatedAt)
		if err != nil {
			return nil, err
		}
		questions = append(questions, q)
	}

	return questions, nil
}
