package handlers

import (
	"errors"

	"github.com/gofiber/fiber/v2"

	"github.com/UmmItKin/cognify/server/internal/repository"
)

// HistoryHandler handles document processing history endpoints.
type HistoryHandler struct {
	repo *repository.HistoryRepository
}

// NewHistoryHandler creates a new HistoryHandler.
func NewHistoryHandler(repo *repository.HistoryRepository) *HistoryHandler {
	return &HistoryHandler{repo: repo}
}

// List returns the authenticated user's recent document history.
func (h *HistoryHandler) List(c *fiber.Ctx) error {
	userID := c.Locals("userID").(string)
	limit := c.QueryInt("limit", 30)

	entries, err := h.repo.ListByUser(c.Context(), userID, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to fetch history",
		})
	}
	return c.JSON(fiber.Map{"history": entries})
}

// Delete removes one history entry.
func (h *HistoryHandler) Delete(c *fiber.Ctx) error {
	userID := c.Locals("userID").(string)
	id := c.Params("id")

	if err := h.repo.Delete(c.Context(), userID, id); err != nil {
		if errors.Is(err, repository.ErrHistoryNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"error": "History entry not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to delete history entry",
		})
	}
	return c.JSON(fiber.Map{"success": true})
}

// Clear removes all history entries for the authenticated user.
func (h *HistoryHandler) Clear(c *fiber.Ctx) error {
	userID := c.Locals("userID").(string)
	if err := h.repo.ClearByUser(c.Context(), userID); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to clear history",
		})
	}
	return c.JSON(fiber.Map{"success": true})
}
