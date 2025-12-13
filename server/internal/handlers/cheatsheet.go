package handlers

import (
	"errors"
	"log"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"

	"github.com/UmmItKin/humanizeAI/server/internal/models"
	"github.com/UmmItKin/humanizeAI/server/internal/repository"
)

// CheatsheetHandler handles cheatsheet-related requests
type CheatsheetHandler struct {
	repo *repository.CheatsheetRepository
}

// NewCheatsheetHandler creates a new cheatsheet handler
func NewCheatsheetHandler(repo *repository.CheatsheetRepository) *CheatsheetHandler {
	return &CheatsheetHandler{repo: repo}
}

// ListCheatsheets retrieves all cheatsheets for the authenticated user
func (h *CheatsheetHandler) ListCheatsheets(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	// Get pagination parameters
	limit := c.QueryInt("limit", 20)
	offset := c.QueryInt("offset", 0)

	if limit > 100 {
		limit = 100
	}
	if limit < 1 {
		limit = 1
	}
	if offset < 0 {
		offset = 0
	}

	// Get cheatsheets from repository
	cheatsheets, err := h.repo.GetCheatsheets(c.Context(), userID, limit, offset)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to retrieve cheatsheets",
		})
	}

	if cheatsheets == nil {
		cheatsheets = []models.Cheatsheet{}
	}

	// Get total count
	total, err := h.repo.CountCheatsheets(c.Context(), userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get cheatsheet count",
		})
	}

	return c.JSON(fiber.Map{
		"cheatsheets": cheatsheets,
		"pagination": fiber.Map{
			"total":  total,
			"limit":  limit,
			"offset": offset,
		},
	})
}

// GetCheatsheet retrieves a single cheatsheet by ID
func (h *CheatsheetHandler) GetCheatsheet(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid cheatsheet ID",
		})
	}

	cheatsheet, err := h.repo.GetCheatsheet(c.Context(), id, userID)
	if err != nil {
		if errors.Is(err, errors.New("no rows in result set")) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"error": "Cheatsheet not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to retrieve cheatsheet",
		})
	}

	return c.JSON(cheatsheet)
}

// CreateCheatsheet creates a new cheatsheet
func (h *CheatsheetHandler) CreateCheatsheet(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	var req models.CreateCheatsheetRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	// Validate required fields
	if req.Title == "" || req.SourceType == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Title and source_type are required",
		})
	}

	// Validate source_type
	if req.SourceType != "pdf" && req.SourceType != "text" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "source_type must be 'pdf' or 'text'",
		})
	}

	// Create cheatsheet
	cheatsheet, err := h.repo.CreateCheatsheet(c.Context(), userID, &req)
	if err != nil {
		log.Printf("Error creating cheatsheet: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to create cheatsheet",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(cheatsheet)
}

// UpdateCheatsheet updates an existing cheatsheet
func (h *CheatsheetHandler) UpdateCheatsheet(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid cheatsheet ID",
		})
	}

	var req models.UpdateCheatsheetRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	// Update cheatsheet
	cheatsheet, err := h.repo.UpdateCheatsheet(c.Context(), id, userID, &req)
	if err != nil {
		if errors.Is(err, errors.New("cheatsheet not found")) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"error": "Cheatsheet not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to update cheatsheet",
		})
	}

	return c.JSON(cheatsheet)
}

// DeleteCheatsheet deletes a cheatsheet
func (h *CheatsheetHandler) DeleteCheatsheet(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid cheatsheet ID",
		})
	}

	err = h.repo.DeleteCheatsheet(c.Context(), id, userID)
	if err != nil {
		if errors.Is(err, errors.New("cheatsheet not found")) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"error": "Cheatsheet not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to delete cheatsheet",
		})
	}

	return c.JSON(fiber.Map{
		"message": "Cheatsheet deleted successfully",
	})
}
