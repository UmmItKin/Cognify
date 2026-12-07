package handlers

import (
	"github.com/gofiber/fiber/v2"

	"github.com/UmmItKin/cognify/server/internal/models"
	"github.com/UmmItKin/cognify/server/internal/repository"
)

// PracticeHandler handles Code Practice workspace persistence endpoints.
type PracticeHandler struct {
	repo *repository.PracticeRepository
}

// NewPracticeHandler creates a new PracticeHandler.
func NewPracticeHandler(repo *repository.PracticeRepository) *PracticeHandler {
	return &PracticeHandler{repo: repo}
}

// GetWorkspace returns the authenticated user's saved practice workspace.
func (h *PracticeHandler) GetWorkspace(c *fiber.Ctx) error {
	userID := c.Locals("userID").(string)
	ws, err := h.repo.GetByUser(c.Context(), userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to load practice workspace",
		})
	}
	return c.JSON(ws)
}

// SaveWorkspace saves the authenticated user's practice workspace snapshot.
func (h *PracticeHandler) SaveWorkspace(c *fiber.Ctx) error {
	userID := c.Locals("userID").(string)
	var ws models.PracticeWorkspace
	if err := c.BodyParser(&ws); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid workspace payload",
		})
	}
	ws.UserID = userID
	if ws.Sources == nil {
		ws.Sources = []models.PracticeSource{}
	}
	if ws.Messages == nil {
		ws.Messages = []models.PracticeMessage{}
	}
	if err := h.repo.Upsert(c.Context(), &ws); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to save practice workspace",
		})
	}
	return c.JSON(fiber.Map{"success": true, "updated_at": ws.UpdatedAt})
}
