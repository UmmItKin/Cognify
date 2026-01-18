package handlers

import (
	"github.com/gofiber/fiber/v2"
)

// Common error messages
const (
	ErrMsgUnauthorized    = "Unauthorized"
	ErrMsgNotFound        = "Resource not found"
	ErrMsgInvalidBody     = "Invalid request body"
	ErrMsgInternalError   = "Internal server error"
	ErrMsgForbidden       = "Forbidden"
	ErrMsgBadRequest      = "Bad request"
)

// Response helpers for consistent API responses

// errorResponse returns a standardized error response
func errorResponse(c *fiber.Ctx, status int, message string) error {
	return c.Status(status).JSON(fiber.Map{
		"error":   true,
		"message": message,
	})
}

// errorResponseWithDetails returns an error response with additional details
func errorResponseWithDetails(c *fiber.Ctx, status int, message, details string) error {
	return c.Status(status).JSON(fiber.Map{
		"error":   true,
		"message": message,
		"details": details,
	})
}

// successResponse returns a standardized success response with data
func successResponse(c *fiber.Ctx, data fiber.Map) error {
	return c.JSON(data)
}

// createdResponse returns a 201 response with data
func createdResponse(c *fiber.Ctx, data fiber.Map) error {
	return c.Status(fiber.StatusCreated).JSON(data)
}

// User context helpers

// userID extracts the user ID from the request context.
// Returns empty string and false if not authenticated.
func userID(c *fiber.Ctx) (string, bool) {
	id, ok := c.Locals("userID").(string)
	return id, ok && id != ""
}

// mustUserID extracts the user ID or returns an unauthorized error.
// Returns the user ID or sends an error response and returns empty string.
func mustUserID(c *fiber.Ctx) (string, error) {
	id, ok := userID(c)
	if !ok {
		return "", errorResponse(c, fiber.StatusUnauthorized, ErrMsgUnauthorized)
	}
	return id, nil
}

// isAdmin checks if the current user is an admin
func isAdmin(c *fiber.Ctx) bool {
	admin, ok := c.Locals("isAdmin").(bool)
	return ok && admin
}

// isSuperAdmin checks if the current user is a super admin
func isSuperAdmin(c *fiber.Ctx) bool {
	superAdmin, ok := c.Locals("isSuperAdmin").(bool)
	return ok && superAdmin
}

// Pagination helpers

// PaginationParams holds pagination parameters
type PaginationParams struct {
	Limit  int
	Offset int
}

// pagination extracts and validates pagination parameters from query string.
// Default limit is 20, max limit is 100.
func pagination(c *fiber.Ctx) PaginationParams {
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

	return PaginationParams{
		Limit:  limit,
		Offset: offset,
	}
}

// paginatedResponse returns a paginated list response
func paginatedResponse(c *fiber.Ctx, key string, items interface{}, total int, p PaginationParams) error {
	return c.JSON(fiber.Map{
		key:      items,
		"total":  total,
		"limit":  p.Limit,
		"offset": p.Offset,
	})
}
