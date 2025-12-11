package handlers

import (
	"errors"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"

	"github.com/UmmItKin/humanizeAI/server/internal/models"
	"github.com/UmmItKin/humanizeAI/server/internal/repository"
)

// AdminHandler handles admin-related requests
type AdminHandler struct {
	repo           *repository.AdminRepository
	inviteCodeRepo *repository.InviteCodeRepository
}

// NewAdminHandler creates a new admin handler
func NewAdminHandler(repo *repository.AdminRepository, inviteCodeRepo *repository.InviteCodeRepository) *AdminHandler {
	return &AdminHandler{
		repo:           repo,
		inviteCodeRepo: inviteCodeRepo,
	}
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

// DeleteUser deletes a user and all their data
func (h *AdminHandler) DeleteUser(c *fiber.Ctx) error {
	userIDStr := c.Params("id")
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid user ID",
		})
	}

	// Get current admin's ID to prevent self-deletion
	currentUserID := c.Locals("userID").(uuid.UUID)
	if userID == currentUserID {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Cannot delete your own account",
		})
	}

	if err := h.repo.DeleteUser(c.Context(), userID); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to delete user",
		})
	}

	return c.JSON(fiber.Map{
		"message": "User deleted successfully",
	})
}

// UpdateUserAdmin toggles a user's admin status
func (h *AdminHandler) UpdateUserAdmin(c *fiber.Ctx) error {
	userIDStr := c.Params("id")
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid user ID",
		})
	}

	// Get current admin's ID to prevent self-modification
	currentUserID := c.Locals("userID").(uuid.UUID)
	if userID == currentUserID {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Cannot modify your own admin status",
		})
	}

	// Check current user's permissions
	currentIsAdmin, currentIsSuperAdmin, _, err := h.repo.GetUserPermissions(c.Context(), currentUserID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to verify permissions",
		})
	}

	// Must be admin or super admin to use this endpoint
	if !currentIsAdmin && !currentIsSuperAdmin {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error": "Insufficient permissions",
		})
	}

	// Check target user's permissions
	targetIsAdmin, targetIsSuperAdmin, targetPromotedBy, err := h.repo.GetUserPermissions(c.Context(), userID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Target user not found",
		})
	}

	// Only super admin can modify super admin users
	if targetIsSuperAdmin && !currentIsSuperAdmin {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error": "Only Super Admin can modify super admin users",
		})
	}

	// Admin can only revoke admin from users they promoted (unless they are super admin)
	if targetIsAdmin && !currentIsSuperAdmin {
		// Check if current user promoted this admin
		if targetPromotedBy == nil || *targetPromotedBy != currentUserID {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "You can only revoke admin from users you promoted",
			})
		}
	}

	var req struct {
		IsAdmin bool `json:"is_admin"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	if err := h.repo.UpdateUserAdmin(c.Context(), userID, req.IsAdmin, currentUserID); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to update user admin status",
		})
	}

	return c.JSON(fiber.Map{
		"message":  "User admin status updated successfully",
		"is_admin": req.IsAdmin,
	})
}

// ==================== Invite Code Management ====================

// GetInviteCodes returns all invite codes
func (h *AdminHandler) GetInviteCodes(c *fiber.Ctx) error {
	limit := c.QueryInt("limit", 20)
	offset := c.QueryInt("offset", 0)

	if limit > 100 {
		limit = 100
	}

	codes, total, err := h.inviteCodeRepo.GetAll(c.Context(), limit, offset)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to fetch invite codes",
		})
	}

	// Convert to response format (hide code hash)
	var response []models.InviteCodeResponse
	for _, code := range codes {
		response = append(response, models.InviteCodeResponse{
			ID:          code.ID,
			CodeHint:    code.CodeHint,
			Description: code.Description,
			MaxUses:     code.MaxUses,
			CurrentUses: code.CurrentUses,
			IsActive:    code.IsActive,
			CreatedAt:   code.CreatedAt,
		})
	}

	return c.JSON(fiber.Map{
		"invite_codes": response,
		"total":        total,
		"limit":        limit,
		"offset":       offset,
	})
}

// CreateInviteCode creates a new invite code
func (h *AdminHandler) CreateInviteCode(c *fiber.Ctx) error {
	var req models.CreateInviteCodeRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	// Validate request
	if err := models.Validate.Struct(req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Validation failed",
			"details": err.Error(),
		})
	}

	// Get admin user ID
	adminID := c.Locals("userID").(uuid.UUID).String()

	code, err := h.inviteCodeRepo.Create(c.Context(), req.Code, req.Description, req.MaxUses, &adminID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to create invite code",
		})
	}

	// Return with the actual code (only time it's shown)
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"invite_code": models.InviteCodeWithCode{
			InviteCodeResponse: models.InviteCodeResponse{
				ID:          code.ID,
				CodeHint:    code.CodeHint,
				Description: code.Description,
				MaxUses:     code.MaxUses,
				CurrentUses: code.CurrentUses,
				IsActive:    code.IsActive,
				CreatedAt:   code.CreatedAt,
			},
			Code: req.Code, // Show the original code only on creation
		},
	})
}

// UpdateInviteCode updates an existing invite code
func (h *AdminHandler) UpdateInviteCode(c *fiber.Ctx) error {
	codeID := c.Params("id")
	if _, err := uuid.Parse(codeID); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid invite code ID",
		})
	}

	var req models.UpdateInviteCodeRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	if err := h.inviteCodeRepo.Update(c.Context(), codeID, &req); err != nil {
		if errors.Is(err, repository.ErrInviteCodeNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"error": "Invite code not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to update invite code",
		})
	}

	// Fetch updated code
	code, err := h.inviteCodeRepo.GetByID(c.Context(), codeID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to fetch updated invite code",
		})
	}

	return c.JSON(fiber.Map{
		"invite_code": models.InviteCodeResponse{
			ID:          code.ID,
			CodeHint:    code.CodeHint,
			Description: code.Description,
			MaxUses:     code.MaxUses,
			CurrentUses: code.CurrentUses,
			IsActive:    code.IsActive,
			CreatedAt:   code.CreatedAt,
		},
	})
}

// DeleteInviteCode deletes an invite code
func (h *AdminHandler) DeleteInviteCode(c *fiber.Ctx) error {
	codeID := c.Params("id")
	if _, err := uuid.Parse(codeID); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid invite code ID",
		})
	}

	if err := h.inviteCodeRepo.Delete(c.Context(), codeID); err != nil {
		if errors.Is(err, repository.ErrInviteCodeNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"error": "Invite code not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to delete invite code",
		})
	}

	return c.JSON(fiber.Map{
		"message": "Invite code deleted successfully",
	})
}
