package handlers

import (
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"github.com/UmmItKin/humanizeAI/server/internal/models"
	"github.com/UmmItKin/humanizeAI/server/internal/repository"
)

type ExamStatsHandler struct {
	examStatsRepo *repository.ExamStatsRepository
}

func NewExamStatsHandler(examStatsRepo *repository.ExamStatsRepository) *ExamStatsHandler {
	return &ExamStatsHandler{
		examStatsRepo: examStatsRepo,
	}
}

// CreateExamStats saves exam stats from frontend
// POST /api/v1/exam-stats
func (h *ExamStatsHandler) CreateExamStats(c *fiber.Ctx) error {
	userIDAny := c.Locals("userId")
	userID, ok := userIDAny.(string)
	if !ok || userID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": true, "message": "Not authenticated"})
	}
	uid, err := uuid.Parse(userID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": true, "message": "Invalid user ID"})
	}

	req := &models.CreateExamStatsRequest{}
	if err := c.BodyParser(req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": true, "message": "Invalid request body"})
	}

	stats, err := h.examStatsRepo.CreateExamStats(c.Context(), uid, req)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": true, "message": "Failed to save exam stats"})
	}

	return c.Status(fiber.StatusCreated).JSON(stats)
}

// GetExamStats retrieves exam stats by ID
// GET /api/v1/exam-stats/:statsId
func (h *ExamStatsHandler) GetExamStats(c *fiber.Ctx) error {
	statsID := c.Params("statsId")
	uid, err := uuid.Parse(statsID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": true, "message": "Invalid stats ID"})
	}

	stats, err := h.examStatsRepo.GetExamStats(c.Context(), uid)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": true, "message": "Exam stats not found"})
	}

	return c.JSON(stats)
}

// GetExamStatsByPaper retrieves all attempts for a specific paper
// GET /api/v1/exam-stats/paper/:paperId
func (h *ExamStatsHandler) GetExamStatsByPaper(c *fiber.Ctx) error {
	userID := c.Locals("userId").(string)
	uid, err := uuid.Parse(userID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": true, "message": "Invalid user ID"})
	}

	paperID := c.Params("paperId")
	pid, err := uuid.Parse(paperID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": true, "message": "Invalid paper ID"})
	}

	stats, err := h.examStatsRepo.GetExamStatsByPaper(c.Context(), uid, pid)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": true, "message": "Failed to retrieve exam stats"})
	}

	return c.JSON(stats)
}

// GetUserExamStats retrieves all exam stats for current user
// GET /api/v1/exam-stats/user/all
func (h *ExamStatsHandler) GetUserExamStats(c *fiber.Ctx) error {
	userID := c.Locals("userId").(string)
	uid, err := uuid.Parse(userID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": true, "message": "Invalid user ID"})
	}

	stats, err := h.examStatsRepo.GetExamStatsForUser(c.Context(), uid)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": true, "message": "Failed to retrieve exam stats"})
	}

	return c.JSON(stats)
}

// GetWrongQuestions retrieves all incorrectly answered questions from an exam attempt
// GET /api/v1/exam-stats/:statsId/wrong-questions
func (h *ExamStatsHandler) GetWrongQuestions(c *fiber.Ctx) error {
	statsID := c.Params("statsId")
	uid, err := uuid.Parse(statsID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": true, "message": "Invalid stats ID"})
	}

	questions, err := h.examStatsRepo.GetWrongQuestionsForSupplements(c.Context(), uid)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": true, "message": "Failed to retrieve wrong questions"})
	}

	return c.JSON(questions)
}
