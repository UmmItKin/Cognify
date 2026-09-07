package repository

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"github.com/UmmItKin/cognify/server/internal/models"
)

var (
	ErrInviteCodeNotFound  = errors.New("invite code not found")
	ErrInviteCodeInvalid   = errors.New("invalid invite code")
	ErrInviteCodeExhausted = errors.New("invite code has reached maximum uses")
	ErrInviteCodeInactive  = errors.New("invite code is no longer active")
	ErrInviteCodeExists    = errors.New("invite code already exists")
)

// InviteCodeRepository handles invite code database operations
type InviteCodeRepository struct {
	pool *pgxpool.Pool
}

// NewInviteCodeRepository creates a new InviteCodeRepository
func NewInviteCodeRepository(pool *pgxpool.Pool) *InviteCodeRepository {
	return &InviteCodeRepository{pool: pool}
}

// hashCode hashes an invite code using bcrypt
func hashCode(code string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(code), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

// verifyCode checks if a code matches a hash
func verifyCode(code, hash string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(code))
	return err == nil
}

// generateCodeHint creates a hint from the code (e.g., "WELCOME" -> "WEL***")
func generateCodeHint(code string) string {
	if len(code) <= 3 {
		return code + "***"
	}
	return code[:3] + "***"
}

// Create creates a new invite code
func (r *InviteCodeRepository) Create(ctx context.Context, code string, description string, maxUses int, createdBy *string) (*models.InviteCode, error) {
	// Hash the code
	codeHash, err := hashCode(code)
	if err != nil {
		return nil, err
	}

	// Generate code hint for identification
	codeHint := generateCodeHint(code)

	inviteCode := &models.InviteCode{
		CodeHint:    codeHint,
		Description: description,
		MaxUses:     maxUses,
		CurrentUses: 0,
		IsActive:    true,
		CreatedBy:   createdBy,
	}

	query := `
		INSERT INTO invite_codes (code_hash, code_hint, description, max_uses, current_uses, is_active, created_by)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, created_at, updated_at`

	err = r.pool.QueryRow(ctx, query,
		codeHash, codeHint, description, maxUses, 0, true, createdBy,
	).Scan(&inviteCode.ID, &inviteCode.CreatedAt, &inviteCode.UpdatedAt)

	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrInviteCodeExists
		}
		return nil, err
	}

	inviteCode.CodeHash = codeHash
	return inviteCode, nil
}

// ValidateAndUse validates an invite code and records its usage
// Uses a provided transaction to ensure atomicity with user creation
func (r *InviteCodeRepository) ValidateAndUse(ctx context.Context, tx pgx.Tx, code string, userID string) (string, error) {
	// Get all active invite codes
	query := `
		SELECT id, code_hash, max_uses, current_uses, is_active
		FROM invite_codes
		WHERE is_active = true`

	rows, err := tx.Query(ctx, query)
	if err != nil {
		return "", err
	}

	var matchedID string
	var matchedMaxUses, matchedCurrentUses int

	// Scan all codes to find match (slow, due to bcrypt)
	// TODO: Optimize by storing fast hash for lookup
	for rows.Next() {
		var id, codeHash string
		var maxUses, currentUses int
		var isActive bool

		if err := rows.Scan(&id, &codeHash, &maxUses, &currentUses, &isActive); err != nil {
			// Log scan error but continue checking other codes
			// This could indicate a schema mismatch
			continue
		}

		if verifyCode(code, codeHash) {
			matchedID = id
			matchedMaxUses = maxUses
			matchedCurrentUses = currentUses
			break
		}
	}

	// Must close before the writes below: the rows hold the transaction's
	// connection, and pgx fails any other query on it with "conn busy".
	rows.Close()
	if err := rows.Err(); err != nil {
		return "", err
	}

	if matchedID == "" {
		return "", ErrInviteCodeInvalid
	}

	// Check usage limits
	if matchedMaxUses > 0 && matchedCurrentUses >= matchedMaxUses {
		return "", ErrInviteCodeExhausted
	}

	// Increment usage count
	_, err = tx.Exec(ctx, `
		UPDATE invite_codes 
		SET current_uses = current_uses + 1, updated_at = NOW()
		WHERE id = $1`, matchedID)
	if err != nil {
		return "", err
	}

	// Record usage
	_, err = tx.Exec(ctx, `
		INSERT INTO invite_code_usage (invite_code_id, user_id)
		VALUES ($1, $2)`, matchedID, userID)
	if err != nil {
		return "", err
	}

	return matchedID, nil
}

// GetAll returns all invite codes
func (r *InviteCodeRepository) GetAll(ctx context.Context, limit, offset int) ([]models.InviteCode, int, error) {
	var total int
	err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM invite_codes").Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	query := `
		SELECT id, code_hint, description, max_uses, current_uses, is_active, created_by, created_at, updated_at
		FROM invite_codes
		ORDER BY created_at DESC
		LIMIT $1 OFFSET $2`

	rows, err := r.pool.Query(ctx, query, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var codes []models.InviteCode
	for rows.Next() {
		var code models.InviteCode
		var codeHint *string
		err := rows.Scan(
			&code.ID,
			&codeHint,
			&code.Description,
			&code.MaxUses,
			&code.CurrentUses,
			&code.IsActive,
			&code.CreatedBy,
			&code.CreatedAt,
			&code.UpdatedAt,
		)
		if err != nil {
			return nil, 0, err
		}
		if codeHint != nil {
			code.CodeHint = *codeHint
		}
		codes = append(codes, code)
	}

	return codes, total, nil
}

// GetByID returns a specific invite code
func (r *InviteCodeRepository) GetByID(ctx context.Context, id string) (*models.InviteCode, error) {
	query := `
		SELECT id, code_hint, description, max_uses, current_uses, is_active, created_by, created_at, updated_at
		FROM invite_codes
		WHERE id = $1`

	var code models.InviteCode
	var codeHint *string
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&code.ID,
		&codeHint,
		&code.Description,
		&code.MaxUses,
		&code.CurrentUses,
		&code.IsActive,
		&code.CreatedBy,
		&code.CreatedAt,
		&code.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrInviteCodeNotFound
		}
		return nil, err
	}
	if codeHint != nil {
		code.CodeHint = *codeHint
	}

	return &code, nil
}

// Update updates an invite code
func (r *InviteCodeRepository) Update(ctx context.Context, id string, req *models.UpdateInviteCodeRequest) error {
	updates := []string{}
	args := []interface{}{}
	argIndex := 1

	if req.Code != nil {
		codeHash, err := hashCode(*req.Code)
		if err != nil {
			return err
		}
		updates = append(updates, fmt.Sprintf("code_hash = $%d", argIndex))
		args = append(args, codeHash)
		argIndex++
	}

	if req.Description != nil {
		updates = append(updates, fmt.Sprintf("description = $%d", argIndex))
		args = append(args, *req.Description)
		argIndex++
	}

	if req.MaxUses != nil {
		updates = append(updates, fmt.Sprintf("max_uses = $%d", argIndex))
		args = append(args, *req.MaxUses)
		argIndex++
	}

	if req.IsActive != nil {
		updates = append(updates, fmt.Sprintf("is_active = $%d", argIndex))
		args = append(args, *req.IsActive)
		argIndex++
	}

	if len(updates) == 0 {
		return nil
	}

	updates = append(updates, "updated_at = NOW()")
	args = append(args, id)

	query := "UPDATE invite_codes SET "
	for i, u := range updates {
		if i > 0 {
			query += ", "
		}
		query += u
	}
	query += fmt.Sprintf(" WHERE id = $%d", argIndex)

	cmdTag, err := r.pool.Exec(ctx, query, args...)
	if err != nil {
		return err
	}

	if cmdTag.RowsAffected() == 0 {
		return ErrInviteCodeNotFound
	}

	return nil
}

// Delete deletes an invite code
func (r *InviteCodeRepository) Delete(ctx context.Context, id string) error {
	cmdTag, err := r.pool.Exec(ctx, "DELETE FROM invite_codes WHERE id = $1", id)
	if err != nil {
		return err
	}

	if cmdTag.RowsAffected() == 0 {
		return ErrInviteCodeNotFound
	}

	return nil
}

// CreateDefaultIfNone creates a default invite code if none exists
func (r *InviteCodeRepository) CreateDefaultIfNone(ctx context.Context) error {
	var count int
	err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM invite_codes").Scan(&count)
	if err != nil {
		return err
	}

	if count == 0 {
		defaultCode := "WELCOME2025"
		_, err = r.Create(ctx, defaultCode, "Default invite code", 0, nil)
		if err != nil {
			return err
		}
		// Note: Default invite code created (check database for details)
	}

	return nil
}
