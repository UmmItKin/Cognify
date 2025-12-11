package repository

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// AdminStats represents dashboard statistics
type AdminStats struct {
	TotalUsers       int `json:"total_users"`
	TotalFlashcards  int `json:"total_flashcard_sets"`
	TotalCards       int `json:"total_cards"`
	UsersToday       int `json:"users_today"`
	UsersThisWeek    int `json:"users_this_week"`
	UsersThisMonth   int `json:"users_this_month"`
}

// UserSummary represents a user in the admin list
type UserSummary struct {
	ID            string  `json:"id"`
	Email         string  `json:"email"`
	DisplayName   string  `json:"display_name"`
	IsAdmin       bool    `json:"is_admin"`
	IsSuperAdmin  bool    `json:"is_super_admin"`
	PromotedBy    *string `json:"promoted_by"`
	CreatedAt     string  `json:"created_at"`
	FlashcardSets int     `json:"flashcard_sets"`
	TotalCards    int     `json:"total_cards"`
}

// AdminRepository handles admin-related database operations
type AdminRepository struct {
	pool *pgxpool.Pool
}

// NewAdminRepository creates a new admin repository
func NewAdminRepository(pool *pgxpool.Pool) *AdminRepository {
	return &AdminRepository{pool: pool}
}

// GetStats retrieves dashboard statistics
func (r *AdminRepository) GetStats(ctx context.Context) (*AdminStats, error) {
	stats := &AdminStats{}

	// Total users
	err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM users`).Scan(&stats.TotalUsers)
	if err != nil {
		return nil, err
	}

	// Total flashcard sets
	err = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM flashcard_sets`).Scan(&stats.TotalFlashcards)
	if err != nil {
		return nil, err
	}

	// Total cards
	err = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM flashcards`).Scan(&stats.TotalCards)
	if err != nil {
		return nil, err
	}

	// Users registered today
	err = r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM users 
		WHERE created_at >= CURRENT_DATE
	`).Scan(&stats.UsersToday)
	if err != nil {
		return nil, err
	}

	// Users registered this week
	err = r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM users 
		WHERE created_at >= DATE_TRUNC('week', CURRENT_DATE)
	`).Scan(&stats.UsersThisWeek)
	if err != nil {
		return nil, err
	}

	// Users registered this month
	err = r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM users 
		WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE)
	`).Scan(&stats.UsersThisMonth)
	if err != nil {
		return nil, err
	}

	return stats, nil
}

// GetUsers retrieves all users with their stats
func (r *AdminRepository) GetUsers(ctx context.Context, limit, offset int) ([]UserSummary, int, error) {
	// Get total count
	var total int
	err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM users`).Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	// Get users with flashcard counts
	rows, err := r.pool.Query(ctx, `
		SELECT 
			u.id,
			u.email,
			COALESCE(u.display_name, '') as display_name,
			u.is_admin,
			COALESCE(u.is_super_admin, false) as is_super_admin,
			u.promoted_by,
			u.created_at,
			COUNT(DISTINCT fs.id) as flashcard_sets,
			COALESCE(SUM(fs.total_cards), 0) as total_cards
		FROM users u
		LEFT JOIN flashcard_sets fs ON fs.user_id = u.id
		GROUP BY u.id
		ORDER BY u.created_at DESC
		LIMIT $1 OFFSET $2
	`, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var users []UserSummary
	for rows.Next() {
		var user UserSummary
		var createdAt interface{}
		err := rows.Scan(
			&user.ID,
			&user.Email,
			&user.DisplayName,
			&user.IsAdmin,
			&user.IsSuperAdmin,
			&user.PromotedBy,
			&createdAt,
			&user.FlashcardSets,
			&user.TotalCards,
		)
		if err != nil {
			return nil, 0, err
		}
		// Format created_at
		if t, ok := createdAt.(interface{ String() string }); ok {
			user.CreatedAt = t.String()
		}
		users = append(users, user)
	}

	return users, total, nil
}

// DeleteUser deletes a user and all their related data
func (r *AdminRepository) DeleteUser(ctx context.Context, userID uuid.UUID) error {
	// Use transaction to ensure all deletes succeed or none
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Delete flashcards first (foreign key constraint)
	_, err = tx.Exec(ctx, `
		DELETE FROM flashcards 
		WHERE set_id IN (SELECT id FROM flashcard_sets WHERE user_id = $1)
	`, userID)
	if err != nil {
		return err
	}

	// Delete flashcard sets
	_, err = tx.Exec(ctx, `DELETE FROM flashcard_sets WHERE user_id = $1`, userID)
	if err != nil {
		return err
	}

	// Delete user
	_, err = tx.Exec(ctx, `DELETE FROM users WHERE id = $1`, userID)
	if err != nil {
		return err
	}

	return tx.Commit(ctx)
}

// UpdateUserAdmin updates a user's admin status and tracks who promoted them
func (r *AdminRepository) UpdateUserAdmin(ctx context.Context, userID uuid.UUID, isAdmin bool, promotedBy uuid.UUID) error {
	if isAdmin {
		// When granting admin, set promoted_by and promoted_at
		_, err := r.pool.Exec(ctx, `
			UPDATE users SET is_admin = $1, promoted_by = $2, promoted_at = NOW(), updated_at = NOW() WHERE id = $3
		`, isAdmin, promotedBy, userID)
		return err
	} else {
		// When revoking admin, clear promoted_by and promoted_at
		_, err := r.pool.Exec(ctx, `
			UPDATE users SET is_admin = $1, promoted_by = NULL, promoted_at = NULL, updated_at = NOW() WHERE id = $2
		`, isAdmin, userID)
		return err
	}
}

// GetUserPermissions retrieves a user's admin, super_admin status and who promoted them
func (r *AdminRepository) GetUserPermissions(ctx context.Context, userID uuid.UUID) (isAdmin bool, isSuperAdmin bool, promotedBy *uuid.UUID, err error) {
	var promotedByNullable *uuid.UUID
	err = r.pool.QueryRow(ctx, `
		SELECT COALESCE(is_admin, false), COALESCE(is_super_admin, false), promoted_by
		FROM users WHERE id = $1
	`, userID).Scan(&isAdmin, &isSuperAdmin, &promotedByNullable)
	promotedBy = promotedByNullable
	return
}
