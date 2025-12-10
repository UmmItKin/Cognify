package handlers

import (
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"

	"github.com/UmmItKin/humanizeAI/server/internal/repository"
)

// FlashcardHandler handles flashcard-related requests
type FlashcardHandler struct {
	repo *repository.FlashcardRepository
}

// NewFlashcardHandler creates a new flashcard handler
func NewFlashcardHandler(repo *repository.FlashcardRepository) *FlashcardHandler {
	return &FlashcardHandler{repo: repo}
}

// CreateSetRequest represents the request body for creating a flashcard set
type CreateSetRequest struct {
	Title      string `json:"title" validate:"required,min=1,max=255"`
	SourceType string `json:"source_type" validate:"omitempty,oneof=pdf text url"`
	SourceName string `json:"source_name" validate:"max=255"`
	Difficulty string `json:"difficulty" validate:"max=50"`
	Flashcards []struct {
		Front    string `json:"front" validate:"required"`
		Back     string `json:"back" validate:"required"`
		Hint     string `json:"hint"`
		Category string `json:"category"`
	} `json:"flashcards" validate:"required,min=1,dive"`
}

// CreateSet creates a new flashcard set with cards
func (h *FlashcardHandler) CreateSet(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	var req CreateSetRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	if req.Title == "" || len(req.Flashcards) == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Title and at least one flashcard are required",
		})
	}

	// Build the set
	set := &repository.FlashcardSet{
		UserID:     userID,
		Title:      req.Title,
		SourceType: req.SourceType,
		SourceName: req.SourceName,
		Difficulty: req.Difficulty,
	}

	// Convert flashcards
	for _, fc := range req.Flashcards {
		set.Flashcards = append(set.Flashcards, repository.Flashcard{
			Front:    fc.Front,
			Back:     fc.Back,
			Hint:     fc.Hint,
			Category: fc.Category,
		})
	}

	// Create in database
	if err := h.repo.CreateSet(c.Context(), set); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to create flashcard set",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"set": set,
	})
}

// GetSet retrieves a single flashcard set with all cards
func (h *FlashcardHandler) GetSet(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	setIDStr := c.Params("id")
	setID, err := uuid.Parse(setIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid set ID",
		})
	}

	set, err := h.repo.GetSetByID(c.Context(), setID, userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to retrieve flashcard set",
		})
	}

	if set == nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Flashcard set not found",
		})
	}

	return c.JSON(fiber.Map{
		"set": set,
	})
}

// ListSets retrieves all flashcard sets for the user
func (h *FlashcardHandler) ListSets(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	// Pagination
	limit := c.QueryInt("limit", 20)
	offset := c.QueryInt("offset", 0)

	if limit > 100 {
		limit = 100
	}

	sets, total, err := h.repo.GetSetsByUserID(c.Context(), userID, limit, offset)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to retrieve flashcard sets",
		})
	}

	return c.JSON(fiber.Map{
		"sets":   sets,
		"total":  total,
		"limit":  limit,
		"offset": offset,
	})
}

// UpdateSetRequest represents the request body for updating a flashcard set
type UpdateSetRequest struct {
	Title      string `json:"title" validate:"required,min=1,max=255"`
	Difficulty string `json:"difficulty" validate:"max=50"`
}

// UpdateSet updates a flashcard set's metadata
func (h *FlashcardHandler) UpdateSet(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	setIDStr := c.Params("id")
	setID, err := uuid.Parse(setIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid set ID",
		})
	}

	var req UpdateSetRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	set := &repository.FlashcardSet{
		ID:         setID,
		UserID:     userID,
		Title:      req.Title,
		Difficulty: req.Difficulty,
	}

	if err := h.repo.UpdateSet(c.Context(), set); err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Flashcard set not found",
		})
	}

	return c.JSON(fiber.Map{
		"message": "Flashcard set updated",
	})
}

// DeleteSet deletes a flashcard set
func (h *FlashcardHandler) DeleteSet(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	setIDStr := c.Params("id")
	setID, err := uuid.Parse(setIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid set ID",
		})
	}

	if err := h.repo.DeleteSet(c.Context(), setID, userID); err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Flashcard set not found",
		})
	}

	return c.JSON(fiber.Map{
		"message": "Flashcard set deleted",
	})
}

// AddCardRequest represents the request body for adding a card
type AddCardRequest struct {
	Front    string `json:"front" validate:"required"`
	Back     string `json:"back" validate:"required"`
	Hint     string `json:"hint"`
	Category string `json:"category"`
}

// AddCard adds a new card to a set
func (h *FlashcardHandler) AddCard(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	setIDStr := c.Params("id")
	setID, err := uuid.Parse(setIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid set ID",
		})
	}

	var req AddCardRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	card := &repository.Flashcard{
		SetID:    setID,
		Front:    req.Front,
		Back:     req.Back,
		Hint:     req.Hint,
		Category: req.Category,
	}

	if err := h.repo.AddCard(c.Context(), card, userID); err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Flashcard set not found or access denied",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"card": card,
	})
}

// UpdateCardRequest represents the request body for updating a card
type UpdateCardRequest struct {
	Front    string `json:"front" validate:"required"`
	Back     string `json:"back" validate:"required"`
	Hint     string `json:"hint"`
	Category string `json:"category"`
}

// UpdateCard updates a flashcard
func (h *FlashcardHandler) UpdateCard(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	cardIDStr := c.Params("cardId")
	cardID, err := uuid.Parse(cardIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid card ID",
		})
	}

	var req UpdateCardRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	card := &repository.Flashcard{
		ID:       cardID,
		Front:    req.Front,
		Back:     req.Back,
		Hint:     req.Hint,
		Category: req.Category,
	}

	if err := h.repo.UpdateCard(c.Context(), card, userID); err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Flashcard not found or access denied",
		})
	}

	return c.JSON(fiber.Map{
		"message": "Flashcard updated",
	})
}

// DeleteCard deletes a flashcard
func (h *FlashcardHandler) DeleteCard(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	cardIDStr := c.Params("cardId")
	cardID, err := uuid.Parse(cardIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid card ID",
		})
	}

	if err := h.repo.DeleteCard(c.Context(), cardID, userID); err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Flashcard not found or access denied",
		})
	}

	return c.JSON(fiber.Map{
		"message": "Flashcard deleted",
	})
}
