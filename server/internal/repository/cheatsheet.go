package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/UmmItKin/humanizeAI/server/internal/models"
)

// Sentinel errors for cheatsheet operations
var (
	ErrCheatsheetNotFound = errors.New("cheatsheet not found")
)

// CheatsheetRepository handles database operations for cheatsheets
type CheatsheetRepository struct {
	pool *pgxpool.Pool
}

// NewCheatsheetRepository creates a new cheatsheet repository
func NewCheatsheetRepository(pool *pgxpool.Pool) *CheatsheetRepository {
	return &CheatsheetRepository{pool: pool}
}

// scanCheatsheet helper function to properly unmarshal JSONB content
func scanCheatsheet(id, userID string, title string, subject, sourceType, sourceName *string, contentBytes []byte, createdAt, updatedAt time.Time) (*models.Cheatsheet, error) {
	var content models.CheatsheetContent
	if err := json.Unmarshal(contentBytes, &content); err != nil {
		return nil, fmt.Errorf("failed to unmarshal content: %w", err)
	}

	sourceTypeStr := "text"
	if sourceType != nil {
		sourceTypeStr = *sourceType
	}

	return &models.Cheatsheet{
		ID:         id,
		UserID:     userID,
		Title:      title,
		Subject:    subject,
		SourceType: sourceTypeStr,
		SourceName: sourceName,
		Content:    content,
		CreatedAt:  createdAt,
		UpdatedAt:  updatedAt,
	}, nil
}

// GetCheatsheets retrieves all cheatsheets for a user with pagination
func (r *CheatsheetRepository) GetCheatsheets(ctx context.Context, userID string, limit, offset int) ([]models.Cheatsheet, error) {
	query := `
		SELECT id, user_id, title, subject, source_type, source_name, content, created_at, updated_at
		FROM cheatsheets
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT $2 OFFSET $3
	`

	rows, err := r.pool.Query(ctx, query, userID, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("query failed: %w", err)
	}
	defer rows.Close()

	var cheatsheets []models.Cheatsheet
	for rows.Next() {
		var id, userIDVal string
		var title string
		var subject, sourceType, sourceName *string
		var contentBytes []byte
		var createdAt, updatedAt time.Time

		if err := rows.Scan(&id, &userIDVal, &title, &subject, &sourceType, &sourceName, &contentBytes, &createdAt, &updatedAt); err != nil {
			return nil, fmt.Errorf("scan failed: %w", err)
		}

		cs, err := scanCheatsheet(id, userIDVal, title, subject, sourceType, sourceName, contentBytes, createdAt, updatedAt)
		if err != nil {
			return nil, err
		}
		cheatsheets = append(cheatsheets, *cs)
	}

	return cheatsheets, rows.Err()
}

// GetCheatsheet retrieves a single cheatsheet by ID
func (r *CheatsheetRepository) GetCheatsheet(ctx context.Context, id, userID string) (*models.Cheatsheet, error) {
	query := `
		SELECT id, user_id, title, subject, source_type, source_name, content, created_at, updated_at
		FROM cheatsheets
		WHERE id = $1 AND user_id = $2
	`

	var csID, csUserID string
	var title string
	var subject, sourceType, sourceName *string
	var contentBytes []byte
	var createdAt, updatedAt time.Time

	err := r.pool.QueryRow(ctx, query, id, userID).Scan(
		&csID, &csUserID, &title, &subject, &sourceType, &sourceName, &contentBytes, &createdAt, &updatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrCheatsheetNotFound
		}
		return nil, fmt.Errorf("query failed: %w", err)
	}

	return scanCheatsheet(csID, csUserID, title, subject, sourceType, sourceName, contentBytes, createdAt, updatedAt)
}

// CreateCheatsheet creates a new cheatsheet
func (r *CheatsheetRepository) CreateCheatsheet(ctx context.Context, userID string, req *models.CreateCheatsheetRequest) (*models.Cheatsheet, error) {
	id := uuid.NewString()
	now := time.Now()

	// Convert content to JSON
	contentJSON, err := json.Marshal(req.Content)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal content: %w", err)
	}

	query := `
		INSERT INTO cheatsheets (id, user_id, title, subject, source_type, source_name, content, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING id, user_id, title, subject, source_type, source_name, content, created_at, updated_at
	`

	var csID, csUserID string
	var title string
	var subject, sourceType, sourceName *string
	var contentBytes []byte
	var createdAt, updatedAt time.Time

	err = r.pool.QueryRow(ctx, query, id, userID, req.Title, req.Subject, req.SourceType, req.SourceName, string(contentJSON), now, now).Scan(
		&csID, &csUserID, &title, &subject, &sourceType, &sourceName, &contentBytes, &createdAt, &updatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("insert failed: %w", err)
	}

	return scanCheatsheet(csID, csUserID, title, subject, sourceType, sourceName, contentBytes, createdAt, updatedAt)
}

// UpdateCheatsheet updates an existing cheatsheet
func (r *CheatsheetRepository) UpdateCheatsheet(ctx context.Context, id, userID string, req *models.UpdateCheatsheetRequest) (*models.Cheatsheet, error) {
	now := time.Now()

	// Build dynamic update query - always include id and userID at fixed positions
	args := []interface{}{now, id, userID}
	argIndex := 4

	updateFields := "updated_at = $1"

	if req.Title != nil {
		updateFields += fmt.Sprintf(", title = $%d", argIndex)
		args = append(args, *req.Title)
		argIndex++
	}
	if req.Subject != nil {
		updateFields += fmt.Sprintf(", subject = $%d", argIndex)
		args = append(args, *req.Subject)
		argIndex++
	}
	if req.Content != nil {
		updateFields += fmt.Sprintf(", content = $%d", argIndex)
		contentJSON, err := json.Marshal(req.Content)
		if err != nil {
			return nil, fmt.Errorf("failed to marshal content: %w", err)
		}
		args = append(args, string(contentJSON))
		argIndex++
	}

	query := fmt.Sprintf(`
		UPDATE cheatsheets
		SET %s
		WHERE id = $2 AND user_id = $3
		RETURNING id, user_id, title, subject, source_type, source_name, content, created_at, updated_at
	`, updateFields)

	var csID, csUserID string
	var title string
	var subject, sourceType, sourceName *string
	var contentBytes []byte
	var createdAt, updatedAt time.Time

	err := r.pool.QueryRow(ctx, query, args...).Scan(
		&csID, &csUserID, &title, &subject, &sourceType, &sourceName, &contentBytes, &createdAt, &updatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("update failed: %w", err)
	}

	return scanCheatsheet(csID, csUserID, title, subject, sourceType, sourceName, contentBytes, createdAt, updatedAt)
}

// DeleteCheatsheet deletes a cheatsheet
func (r *CheatsheetRepository) DeleteCheatsheet(ctx context.Context, id, userID string) error {
	query := `
		DELETE FROM cheatsheets
		WHERE id = $1 AND user_id = $2
	`

	result, err := r.pool.Exec(ctx, query, id, userID)
	if err != nil {
		return fmt.Errorf("delete failed: %w", err)
	}

	if result.RowsAffected() == 0 {
		return ErrCheatsheetNotFound
	}

	return nil
}

// CountCheatsheets returns the total count of cheatsheets for a user
func (r *CheatsheetRepository) CountCheatsheets(ctx context.Context, userID string) (int, error) {
	query := `
		SELECT COUNT(*) FROM cheatsheets WHERE user_id = $1
	`

	var count int
	err := r.pool.QueryRow(ctx, query, userID).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("count query failed: %w", err)
	}

	return count, nil
}
