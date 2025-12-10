package handlers

import (
	"github.com/gofiber/fiber/v2"

	"github.com/UmmItKin/humanizeAI/server/internal/repository"
)

// AdminHandler handles admin-related requests
type AdminHandler struct {
	repo *repository.AdminRepository
}

// NewAdminHandler creates a new admin handler
func NewAdminHandler(repo *repository.AdminRepository) *AdminHandler {
	return &AdminHandler{repo: repo}
}

// GetStats returns dashboard statistics
func (h *AdminHandler) GetStats(c *fiber.Ctx) error {
	stats, err := h.repo.GetStats(c.Context())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to fetch statistics",
		})
	}

	return c.JSON(fiber.Map{
		"stats": stats,
	})
}

// GetUsers returns paginated list of users
func (h *AdminHandler) GetUsers(c *fiber.Ctx) error {
	limit := c.QueryInt("limit", 20)
	offset := c.QueryInt("offset", 0)

	if limit > 100 {
		limit = 100
	}

	users, total, err := h.repo.GetUsers(c.Context(), limit, offset)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to fetch users",
		})
	}

	return c.JSON(fiber.Map{
		"users":  users,
		"total":  total,
		"limit":  limit,
		"offset": offset,
	})
}
