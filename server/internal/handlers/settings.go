package handlers

import (
	"bufio"
	"context"
	"encoding/json"
	"strings"

	"github.com/gofiber/fiber/v2"

	"github.com/UmmItKin/cognify/server/internal/acp"
	"github.com/UmmItKin/cognify/server/internal/models"
	"github.com/UmmItKin/cognify/server/internal/repository"
)

type SettingsHandler struct {
	settingsRepo *repository.SystemSettingRepository
	historyRepo  *repository.HistoryRepository
	acpClient    *acp.Client
}

func NewSettingsHandler(settingsRepo *repository.SystemSettingRepository, historyRepo *repository.HistoryRepository, acpClient *acp.Client) *SettingsHandler {
	return &SettingsHandler{
		settingsRepo: settingsRepo,
		historyRepo:  historyRepo,
		acpClient:    acpClient,
	}
}

func (h *SettingsHandler) saveHistory(ctx context.Context, userID string, req models.LLMRequest, provider, outputText string, usage *acp.UsageStats) {
	if h.historyRepo == nil || userID == "" || req.Mode == "" || outputText == "" {
		return
	}
	input := req.InputText
	if input == "" {
		for _, m := range req.Messages {
			if m.Role == "user" {
				input = m.Content
				break
			}
		}
	}
	_ = h.historyRepo.Create(ctx, &models.HistoryEntry{
		UserID:     userID,
		Mode:       req.Mode,
		InputText:  input,
		OutputText: outputText,
		Provider:   provider,
		Usage:      usage,
	})
}

func (h *SettingsHandler) GetLLMConfig(c *fiber.Ctx) error {
	return c.JSON(models.LLMConfigResponse{
		ActiveProvider: "agy",
		Providers: []models.LLMProviderInfo{
			{
				ID:        "agy",
				Name:      "Antigravity ACP",
				Model:     "agy-acp",
				HasAPIKey: true,
				IsActive:  true,
			},
		},
	})
}

func (h *SettingsHandler) GetAdminLLMConfig(c *fiber.Ctx) error {
	return c.JSON(models.AdminLLMConfigResponse{
		ActiveProvider: "agy",
		Providers: []models.AdminLLMProviderInfo{
			{
				ID:     "agy",
				Name:   "Antigravity ACP",
				APIKey: "local-acp",
				Model:  "agy-acp",
			},
		},
	})
}

func (h *SettingsHandler) UpdateLLMProvider(c *fiber.Ctx) error {
	if c.Params("provider") != "agy" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Only agy provider is supported",
		})
	}
	return c.JSON(fiber.Map{
		"success": true,
		"message": "Antigravity ACP requires no API key",
	})
}

func (h *SettingsHandler) SetActiveProvider(c *fiber.Ctx) error {
	var req struct {
		Provider string `json:"provider" validate:"required,oneof=agy"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}
	if req.Provider != "agy" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Only agy provider is supported",
		})
	}
	return c.JSON(fiber.Map{
		"success":         true,
		"active_provider": "agy",
	})
}

func splitPromptMessages(messages []models.LLMMessage) (string, string) {
	var sysParts, userParts []string
	for _, m := range messages {
		if m.Role == "system" {
			sysParts = append(sysParts, m.Content)
		} else {
			userParts = append(userParts, m.Content)
		}
	}
	return strings.Join(sysParts, "\n\n"), strings.Join(userParts, "\n\n")
}

func (h *SettingsHandler) ProxyLLM(c *fiber.Ctx) error {
	if h.acpClient == nil {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"error":    "Antigravity ACP client not initialized",
			"provider": "agy",
		})
	}

	var req models.LLMRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	sysPrompt, userContent := splitPromptMessages(req.Messages)
	reply, usage, err := h.acpClient.PromptStream(c.Context(), sysPrompt, userContent, nil)
	if err != nil {
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{
			"error":    err.Error(),
			"provider": "agy",
		})
	}

	return c.JSON(fiber.Map{
		"choices": []fiber.Map{
			{
				"message": fiber.Map{
					"role":    "assistant",
					"content": reply,
				},
			},
		},
		"usage": usage,
	})
}

func writeSSEEvent(w *bufio.Writer, event string, payload any) {
	data, err := json.Marshal(payload)
	if err != nil {
		return
	}
	_, _ = w.WriteString("event: " + event + "\ndata: ")
	_, _ = w.Write(data)
	_, _ = w.WriteString("\n\n")
	_ = w.Flush()
}

// ProxyLLMStream streams real-time progress events via SSE and finishes with
// a "done" event carrying the OpenAI-compatible completion payload.
func (h *SettingsHandler) ProxyLLMStream(c *fiber.Ctx) error {
	if h.acpClient == nil {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"error":    "Antigravity ACP client not initialized",
			"provider": "agy",
		})
	}

	userID, _ := c.Locals("userID").(string)
	var req models.LLMRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	c.Set("Content-Type", "text/event-stream")
	c.Set("Cache-Control", "no-cache")
	c.Set("Connection", "keep-alive")

	sysPrompt, userContent := splitPromptMessages(req.Messages)
	ctx := context.Background()

	c.Context().SetBodyStreamWriter(func(w *bufio.Writer) {
		reply, usage, err := h.acpClient.PromptStream(ctx, sysPrompt, userContent, func(ev acp.ProgressEvent) {
			writeSSEEvent(w, "progress", ev)
		})
		if err != nil {
			writeSSEEvent(w, "error", fiber.Map{"error": err.Error()})
			return
		}
		h.saveHistory(ctx, userID, req, "agy", reply, usage)
		writeSSEEvent(w, "done", fiber.Map{
			"choices": []fiber.Map{
				{
					"message": fiber.Map{
						"role":    "assistant",
						"content": reply,
					},
				},
			},
			"usage": usage,
		})
	})

	return nil
}

// GetAgyUsage returns the local Antigravity account quota buckets.
func (h *SettingsHandler) GetAgyUsage(c *fiber.Ctx) error {
	if h.acpClient == nil {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"error": "Antigravity ACP client not initialized",
		})
	}
	data, err := h.acpClient.FetchQuota(c.Context())
	if err != nil {
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{
			"error": err.Error(),
		})
	}
	c.Set("Content-Type", "application/json")
	return c.Send(data)
}
