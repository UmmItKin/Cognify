package handlers

import (
	"encoding/json"
	"log"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"

	"github.com/UmmItKin/humanizeAI/server/internal/repository"
)

// ExamPaperHandler handles exam paper requests
type ExamPaperHandler struct {
	repo *repository.ExamPaperRepository
}

// NewExamPaperHandler creates a new exam paper handler
func NewExamPaperHandler(repo *repository.ExamPaperRepository) *ExamPaperHandler {
	return &ExamPaperHandler{repo: repo}
}

// CreatePaperRequest represents the request body for creating an exam paper
type CreatePaperRequest struct {
	Title      string `json:"title" validate:"required,min=1,max=255"`
	Subject    string `json:"subject" validate:"max=255"`
	Duration   string `json:"duration" validate:"max=50"`
	TotalMarks int    `json:"total_marks" validate:"min=1"`
	Difficulty string `json:"difficulty" validate:"max=50"`
	SourceType string `json:"source_type" validate:"omitempty,oneof=pdf text"`
	SourceName string `json:"source_name" validate:"max=255"`
	Sections   []struct {
		Title            string `json:"title" validate:"required"`
		Description      string `json:"description"`
		MarksPerQuestion int    `json:"marks_per_question" validate:"min=1"`
		Questions        []struct {
			Type        string          `json:"type" validate:"required"`
			Question    string          `json:"question" validate:"required"`
			Options     json.RawMessage `json:"options"`
			Answer      string          `json:"answer" validate:"required"`
			Explanation string          `json:"explanation"`
			Hint        string          `json:"hint"`
			KeyPoints   json.RawMessage `json:"key_points"`
			Rubric      json.RawMessage `json:"rubric"`
		} `json:"questions" validate:"required,min=1,dive"`
	} `json:"sections" validate:"required,min=1,dive"`
}

// CreatePaper creates a new exam paper with sections and questions
func (h *ExamPaperHandler) CreatePaper(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	var req CreatePaperRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	if req.Title == "" || len(req.Sections) == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Title and at least one section are required",
		})
	}

	// Build the paper
	paper := &repository.ExamPaperSet{
		UserID:     userID,
		Title:      req.Title,
		Subject:    req.Subject,
		Duration:   req.Duration,
		TotalMarks: req.TotalMarks,
		Difficulty: req.Difficulty,
		SourceType: req.SourceType,
		SourceName: req.SourceName,
	}

	// Convert sections and questions
	for _, s := range req.Sections {
		section := repository.ExamSection{
			Title:            s.Title,
			Description:      s.Description,
			MarksPerQuestion: s.MarksPerQuestion,
		}

		for _, q := range s.Questions {
			var explanation *string
			if q.Explanation != "" {
				explanation = &q.Explanation
			}
			var hint *string
			if q.Hint != "" {
				hint = &q.Hint
			}
			question := repository.ExamQuestion{
				QuestionType: q.Type,
				Question:     q.Question,
				Options:      q.Options,
				Answer:       q.Answer,
				Explanation:  explanation,
				Hint:         hint,
				KeyPoints:    q.KeyPoints,
				Rubric:       q.Rubric,
			}
			section.Questions = append(section.Questions, question)
		}

		paper.Sections = append(paper.Sections, section)
	}

	// Create in database
	if err := h.repo.CreatePaper(c.Context(), paper); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to create exam paper",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"paper": paper,
	})
}

// GetPaper retrieves a single exam paper with all sections and questions
func (h *ExamPaperHandler) GetPaper(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	paperIDStr := c.Params("id")
	paperID, err := uuid.Parse(paperIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid paper ID",
		})
	}

	paper, err := h.repo.GetPaperByID(c.Context(), paperID, userID)
	if err != nil {
		log.Printf("❌ GetPaper error for ID %s: %v", paperID, err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "Failed to retrieve exam paper",
			"details": err.Error(),
		})
	}

	if paper == nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Exam paper not found",
		})
	}

	return c.JSON(fiber.Map{
		"paper": paper,
	})
}

// ListPapers retrieves all exam papers for the user
func (h *ExamPaperHandler) ListPapers(c *fiber.Ctx) error {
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

	papers, total, err := h.repo.GetPapersByUserID(c.Context(), userID, limit, offset)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to retrieve exam papers",
		})
	}

	return c.JSON(fiber.Map{
		"papers": papers,
		"total":  total,
		"limit":  limit,
		"offset": offset,
	})
}

// DeletePaper deletes an exam paper
func (h *ExamPaperHandler) DeletePaper(c *fiber.Ctx) error {
	userID, ok := c.Locals("userID").(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	paperIDStr := c.Params("id")
	paperID, err := uuid.Parse(paperIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid paper ID",
		})
	}

	if err := h.repo.DeletePaper(c.Context(), paperID, userID); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to delete exam paper",
		})
	}

	return c.JSON(fiber.Map{
		"message": "Exam paper deleted successfully",
	})
}
