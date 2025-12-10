package repository

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// FlashcardSet represents a collection of flashcards
type FlashcardSet struct {
	ID         uuid.UUID   `json:"id"`
	UserID     uuid.UUID   `json:"user_id"`
	Title      string      `json:"title"`
	SourceType string      `json:"source_type,omitempty"` // pdf, text, url
	SourceName string      `json:"source_name,omitempty"`
	Difficulty string      `json:"difficulty,omitempty"`
	TotalCards int         `json:"total_cards"`
	CreatedAt  time.Time   `json:"created_at"`
	Flashcards []Flashcard `json:"flashcards,omitempty"`
}

// Flashcard represents a single flashcard
type Flashcard struct {
	ID         uuid.UUID `json:"id"`
	SetID      uuid.UUID `json:"set_id"`
	Front      string    `json:"front"`
	Back       string    `json:"back"`
	Hint       string    `json:"hint,omitempty"`
	Category   string    `json:"category,omitempty"`
	OrderIndex int       `json:"order_index"`
	CreatedAt  time.Time `json:"created_at"`
}

// FlashcardRepository handles flashcard database operations
type FlashcardRepository struct {
	pool *pgxpool.Pool
}

// NewFlashcardRepository creates a new flashcard repository
func NewFlashcardRepository(pool *pgxpool.Pool) *FlashcardRepository {
	return &FlashcardRepository{pool: pool}
}

// CreateSet creates a new flashcard set with cards
func (r *FlashcardRepository) CreateSet(ctx context.Context, set *FlashcardSet) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Calculate total cards
	set.TotalCards = len(set.Flashcards)

	// Insert the set
	err = tx.QueryRow(ctx, `
		INSERT INTO flashcard_sets (user_id, title, source_type, source_name, difficulty, total_cards)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, created_at
	`, set.UserID, set.Title, set.SourceType, set.SourceName, set.Difficulty, set.TotalCards).Scan(
		&set.ID, &set.CreatedAt,
	)
	if err != nil {
		return err
	}

	// Insert all flashcards
	for i := range set.Flashcards {
		card := &set.Flashcards[i]
		card.SetID = set.ID
		card.OrderIndex = i

		err = tx.QueryRow(ctx, `
			INSERT INTO flashcards (set_id, front, back, hint, category, order_index)
			VALUES ($1, $2, $3, $4, $5, $6)
			RETURNING id, created_at
		`, card.SetID, card.Front, card.Back, card.Hint, card.Category, card.OrderIndex).Scan(
			&card.ID, &card.CreatedAt,
		)
		if err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}

// GetSetByID retrieves a flashcard set with all its cards
func (r *FlashcardRepository) GetSetByID(ctx context.Context, setID, userID uuid.UUID) (*FlashcardSet, error) {
	set := &FlashcardSet{}

	// Get the set
	err := r.pool.QueryRow(ctx, `
		SELECT id, user_id, title, source_type, source_name, difficulty, total_cards, created_at
		FROM flashcard_sets
		WHERE id = $1 AND user_id = $2
	`, setID, userID).Scan(
		&set.ID, &set.UserID, &set.Title,
		&set.SourceType, &set.SourceName, &set.Difficulty, &set.TotalCards, &set.CreatedAt,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	// Get all flashcards for this set
	rows, err := r.pool.Query(ctx, `
		SELECT id, set_id, front, back, hint, category, order_index, created_at
		FROM flashcards
		WHERE set_id = $1
		ORDER BY order_index ASC
	`, setID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var card Flashcard
		err := rows.Scan(&card.ID, &card.SetID, &card.Front, &card.Back, &card.Hint, &card.Category, &card.OrderIndex, &card.CreatedAt)
		if err != nil {
			return nil, err
		}
		set.Flashcards = append(set.Flashcards, card)
	}

	return set, nil
}

// GetSetsByUserID retrieves all flashcard sets for a user (without cards)
func (r *FlashcardRepository) GetSetsByUserID(ctx context.Context, userID uuid.UUID, limit, offset int) ([]FlashcardSet, int, error) {
	// Get total count
	var total int
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM flashcard_sets WHERE user_id = $1
	`, userID).Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	// Get sets
	rows, err := r.pool.Query(ctx, `
		SELECT id, user_id, title, source_type, source_name, difficulty, total_cards, created_at
		FROM flashcard_sets
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT $2 OFFSET $3
	`, userID, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var sets []FlashcardSet
	for rows.Next() {
		var set FlashcardSet
		err := rows.Scan(
			&set.ID, &set.UserID, &set.Title,
			&set.SourceType, &set.SourceName, &set.Difficulty, &set.TotalCards, &set.CreatedAt,
		)
		if err != nil {
			return nil, 0, err
		}
		sets = append(sets, set)
	}

	return sets, total, nil
}

// UpdateSet updates a flashcard set's metadata
func (r *FlashcardRepository) UpdateSet(ctx context.Context, set *FlashcardSet) error {
	result, err := r.pool.Exec(ctx, `
		UPDATE flashcard_sets
		SET title = $1, difficulty = $2
		WHERE id = $3 AND user_id = $4
	`, set.Title, set.Difficulty, set.ID, set.UserID)
	if err != nil {
		return err
	}

	if result.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}

	return nil
}

// DeleteSet deletes a flashcard set and all its cards
func (r *FlashcardRepository) DeleteSet(ctx context.Context, setID, userID uuid.UUID) error {
	result, err := r.pool.Exec(ctx, `
		DELETE FROM flashcard_sets WHERE id = $1 AND user_id = $2
	`, setID, userID)
	if err != nil {
		return err
	}

	if result.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}

	return nil
}

// AddCard adds a new card to a set
func (r *FlashcardRepository) AddCard(ctx context.Context, card *Flashcard, userID uuid.UUID) error {
	// Verify ownership
	var ownerID uuid.UUID
	err := r.pool.QueryRow(ctx, `
		SELECT user_id FROM flashcard_sets WHERE id = $1
	`, card.SetID).Scan(&ownerID)
	if err != nil {
		return err
	}
	if ownerID != userID {
		return pgx.ErrNoRows
	}

	// Get max order_index
	var maxIdx int
	r.pool.QueryRow(ctx, `
		SELECT COALESCE(MAX(order_index), -1) FROM flashcards WHERE set_id = $1
	`, card.SetID).Scan(&maxIdx)

	card.OrderIndex = maxIdx + 1

	err = r.pool.QueryRow(ctx, `
		INSERT INTO flashcards (set_id, front, back, hint, category, order_index)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, created_at
	`, card.SetID, card.Front, card.Back, card.Hint, card.Category, card.OrderIndex).Scan(&card.ID, &card.CreatedAt)
	if err != nil {
		return err
	}

	// Update total_cards count
	_, err = r.pool.Exec(ctx, `
		UPDATE flashcard_sets SET total_cards = total_cards + 1 WHERE id = $1
	`, card.SetID)

	return err
}

// UpdateCard updates a flashcard
func (r *FlashcardRepository) UpdateCard(ctx context.Context, card *Flashcard, userID uuid.UUID) error {
	result, err := r.pool.Exec(ctx, `
		UPDATE flashcards f
		SET front = $1, back = $2, hint = $3, category = $4
		FROM flashcard_sets fs
		WHERE f.id = $5 AND f.set_id = fs.id AND fs.user_id = $6
	`, card.Front, card.Back, card.Hint, card.Category, card.ID, userID)
	if err != nil {
		return err
	}

	if result.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}

	return nil
}

// DeleteCard deletes a flashcard
func (r *FlashcardRepository) DeleteCard(ctx context.Context, cardID, userID uuid.UUID) error {
	// Get set_id first for updating total_cards
	var setID uuid.UUID
	err := r.pool.QueryRow(ctx, `
		SELECT f.set_id FROM flashcards f
		JOIN flashcard_sets fs ON f.set_id = fs.id
		WHERE f.id = $1 AND fs.user_id = $2
	`, cardID, userID).Scan(&setID)
	if err != nil {
		return err
	}

	result, err := r.pool.Exec(ctx, `
		DELETE FROM flashcards WHERE id = $1
	`, cardID)
	if err != nil {
		return err
	}

	if result.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}

	// Update total_cards count
	_, err = r.pool.Exec(ctx, `
		UPDATE flashcard_sets SET total_cards = total_cards - 1 WHERE id = $1
	`, setID)

	return err
}
