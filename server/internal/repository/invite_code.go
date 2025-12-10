package repository

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/UmmItKin/humanizeAI/server/internal/models"
	"golang.org/x/crypto/bcrypt"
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
	db *sql.DB
}

// NewInviteCodeRepository creates a new InviteCodeRepository
func NewInviteCodeRepository(db *sql.DB) *InviteCodeRepository {
	return &InviteCodeRepository{db: db}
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

	err = r.db.QueryRowContext(ctx, query,
		codeHash, codeHint, description, maxUses, 0, true, createdBy,
	).Scan(&inviteCode.ID, &inviteCode.CreatedAt, &inviteCode.UpdatedAt)

	if err != nil {
		return nil, err
	}

	inviteCode.CodeHash = codeHash
	return inviteCode, nil
}

// ValidateAndUse validates an invite code and records its usage
// Returns the invite code ID if valid, or an error
func (r *InviteCodeRepository) ValidateAndUse(ctx context.Context, code string, userID string) (string, error) {
	// Get all active invite codes
	query := `
		SELECT id, code_hash, max_uses, current_uses, is_active
		FROM invite_codes
		WHERE is_active = true`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return "", err
	}
	defer rows.Close()

	var matchedID string
	var matchedMaxUses, matchedCurrentUses int

	for rows.Next() {
		var id, codeHash string
		var maxUses, currentUses int
		var isActive bool

		if err := rows.Scan(&id, &codeHash, &maxUses, &currentUses, &isActive); err != nil {
			continue
		}

		// Check if code matches this hash
		if verifyCode(code, codeHash) {
			matchedID = id
			matchedMaxUses = maxUses
			matchedCurrentUses = currentUses
			break
		}
	}

	if matchedID == "" {
		return "", ErrInviteCodeInvalid
	}

	// Check if code has remaining uses (0 = unlimited)
	if matchedMaxUses > 0 && matchedCurrentUses >= matchedMaxUses {
		return "", ErrInviteCodeExhausted
	}

	// Start transaction
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()

	// Increment usage count
	_, err = tx.ExecContext(ctx, `
		UPDATE invite_codes 
		SET current_uses = current_uses + 1, updated_at = NOW()
		WHERE id = $1`, matchedID)
	if err != nil {
		return "", err
	}

	// Record usage
	_, err = tx.ExecContext(ctx, `
		INSERT INTO invite_code_usage (invite_code_id, user_id)
		VALUES ($1, $2)`, matchedID, userID)
	if err != nil {
		return "", err
	}

	if err := tx.Commit(); err != nil {
		return "", err
	}

	return matchedID, nil
}

// GetAll returns all invite codes (for admin)
func (r *InviteCodeRepository) GetAll(ctx context.Context, limit, offset int) ([]models.InviteCode, int, error) {
	// Get total count
	var total int
	err := r.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM invite_codes").Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	query := `
		SELECT id, code_hint, description, max_uses, current_uses, is_active, created_by, created_at, updated_at
		FROM invite_codes
		ORDER BY created_at DESC
		LIMIT $1 OFFSET $2`

	rows, err := r.db.QueryContext(ctx, query, limit, offset)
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
	err := r.db.QueryRowContext(ctx, query, id).Scan(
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
	if err == sql.ErrNoRows {
		return nil, ErrInviteCodeNotFound
	}
	if err != nil {
		return nil, err
	}
	if codeHint != nil {
		code.CodeHint = *codeHint
	}

	return &code, nil
}

// Update updates an invite code
func (r *InviteCodeRepository) Update(ctx context.Context, id string, req *models.UpdateInviteCodeRequest) error {
	// Build dynamic update query
	updates := []string{}
	args := []interface{}{}
	argIndex := 1

	if req.Code != nil {
		// Hash new code
		codeHash, err := hashCode(*req.Code)
		if err != nil {
			return err
		}
		updates = append(updates, "code_hash = $"+string(rune('0'+argIndex)))
		args = append(args, codeHash)
		argIndex++
	}

	if req.Description != nil {
		updates = append(updates, "description = $"+string(rune('0'+argIndex)))
		args = append(args, *req.Description)
		argIndex++
	}

	if req.MaxUses != nil {
		updates = append(updates, "max_uses = $"+string(rune('0'+argIndex)))
		args = append(args, *req.MaxUses)
		argIndex++
	}

	if req.IsActive != nil {
		updates = append(updates, "is_active = $"+string(rune('0'+argIndex)))
		args = append(args, *req.IsActive)
		argIndex++
	}

	if len(updates) == 0 {
		return nil // Nothing to update
	}

	// Add updated_at
	updates = append(updates, "updated_at = NOW()")

	// Add id as last argument
	args = append(args, id)

	query := "UPDATE invite_codes SET "
	for i, u := range updates {
		if i > 0 {
			query += ", "
		}
		query += u
	}
	query += " WHERE id = $" + string(rune('0'+argIndex))

	result, err := r.db.ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}

	rows, _ := result.RowsAffected()
	if rows == 0 {
		return ErrInviteCodeNotFound
	}

	return nil
}

// Delete deletes an invite code
func (r *InviteCodeRepository) Delete(ctx context.Context, id string) error {
	result, err := r.db.ExecContext(ctx, "DELETE FROM invite_codes WHERE id = $1", id)
	if err != nil {
		return err
	}

	rows, _ := result.RowsAffected()
	if rows == 0 {
		return ErrInviteCodeNotFound
	}

	return nil
}

// HasAnyActiveCode checks if there are any active invite codes
func (r *InviteCodeRepository) HasAnyActiveCode(ctx context.Context) (bool, error) {
	var count int
	err := r.db.QueryRowContext(ctx, `
		SELECT COUNT(*) FROM invite_codes 
		WHERE is_active = true 
		AND (max_uses = 0 OR current_uses < max_uses)`).Scan(&count)
	if err != nil {
		return false, err
	}
	return count > 0, nil
}

// CreateDefaultIfNone creates a default invite code if none exists
func (r *InviteCodeRepository) CreateDefaultIfNone(ctx context.Context) error {
	var count int
	err := r.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM invite_codes").Scan(&count)
	if err != nil {
		return err
	}

	if count == 0 {
		// Create default invite code: "WELCOME2025"
		defaultCode := "WELCOME2025"
		_, err = r.Create(ctx, defaultCode, "Default invite code", 0, nil)
		if err != nil {
			return err
		}
		// Log the default code (in production you'd want a better way to communicate this)
		println("📝 Created default invite code: " + defaultCode)
	}

	return nil
}

// Unused function to avoid import error
var _ = time.Now
