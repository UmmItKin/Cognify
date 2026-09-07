package handlers

import (
	"github.com/UmmItKin/cognify/server/internal/models"
	"github.com/UmmItKin/cognify/server/internal/repository"
	"github.com/gofiber/fiber/v2"
)

type ExamStatsHandler struct {
	examStatsRepo *repository.ExamStatsRepository
}

func NewExamStatsHandler(examStatsRepo *repository.ExamStatsRepository) *ExamStatsHandler {
	return &ExamStatsHandler{
		examStatsRepo: examStatsRepo,
	}
}

// fail writes this file's error shape: {"error": true, "message": "..."}.
//
// Note this differs from every other handler, which returns {"error": "<msg>"}
// (102 call sites vs these 9). The frontend's ApiError type matches THIS shape,
// and src/lib/api/admin.ts reads `result.error || result.message` to tolerate
// both. Unifying the two is a wire-format change across every endpoint, so it
// is deliberately not done here.
func fail(c *fiber.Ctx, status int, message string) error {
	return c.Status(status).JSON(fiber.Map{"error": true, "message": message})
}

// CreateExamStats saves exam stats from frontend
// POST /api/v1/exam-stats
func (h *ExamStatsHandler) CreateExamStats(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(string)
	if !ok || userID == "" {
		return fail(c, fiber.StatusUnauthorized, "Not authenticated")
	}

	req := &models.CreateExamStatsRequest{}
	if err := c.BodyParser(req); err != nil {
		return fail(c, fiber.StatusBadRequest, "Invalid request body")
	}

	stats, err := h.examStatsRepo.CreateExamStats(c.Context(), userID, req)
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to save exam stats")
	}

	return c.Status(fiber.StatusCreated).JSON(stats)
}

// GetExamStats retrieves exam stats by ID
// GET /api/v1/exam-stats/:statsId
func (h *ExamStatsHandler) GetExamStats(c *fiber.Ctx) error {
	statsID := c.Params("statsId")

	stats, err := h.examStatsRepo.GetExamStats(c.Context(), statsID)
	if err != nil {
		return fail(c, fiber.StatusNotFound, "Exam stats not found")
	}

	return c.JSON(stats)
}

// GetExamStatsByPaper retrieves all attempts for a specific paper
// GET /api/v1/exam-stats/paper/:paperId
func (h *ExamStatsHandler) GetExamStatsByPaper(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(string)
	if !ok || userID == "" {
		return fail(c, fiber.StatusUnauthorized, "Not authenticated")
	}
	paperID := c.Params("paperId")

	stats, err := h.examStatsRepo.GetExamStatsByPaper(c.Context(), userID, paperID)
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to retrieve exam stats")
	}

	return c.JSON(stats)
}

// GetUserExamStats retrieves all exam stats for current user
// GET /api/v1/exam-stats/user/all
func (h *ExamStatsHandler) GetUserExamStats(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(string)
	if !ok || userID == "" {
		return fail(c, fiber.StatusUnauthorized, "Not authenticated")
	}

	stats, err := h.examStatsRepo.GetExamStatsForUser(c.Context(), userID)
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to retrieve exam stats")
	}

	return c.JSON(stats)
}

// GetWrongQuestions retrieves all incorrectly answered questions from an exam attempt
// GET /api/v1/exam-stats/:statsId/wrong-questions
func (h *ExamStatsHandler) GetWrongQuestions(c *fiber.Ctx) error {
	statsID := c.Params("statsId")

	questions, err := h.examStatsRepo.GetWrongQuestionsForSupplements(c.Context(), statsID)
	if err != nil {
		return fail(c, fiber.StatusInternalServerError, "Failed to retrieve wrong questions")
	}

	return c.JSON(questions)
}
