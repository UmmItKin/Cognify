package handlers

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"

	"github.com/UmmItKin/cognify/server/internal/acp"
	"github.com/UmmItKin/cognify/server/internal/models"
	"github.com/UmmItKin/cognify/server/internal/repository"
)

// SettingsHandler handles system settings endpoints
type SettingsHandler struct {
	settingsRepo *repository.SystemSettingRepository
	acpClient    *acp.Client
}

// NewSettingsHandler creates a new settings handler
func NewSettingsHandler(settingsRepo *repository.SystemSettingRepository, acpClient *acp.Client) *SettingsHandler {
	return &SettingsHandler{settingsRepo: settingsRepo, acpClient: acpClient}
}

// GetLLMConfig returns the LLM configuration (for all authenticated users)
// Only returns if API key is configured, not the actual key
func (h *SettingsHandler) GetLLMConfig(c *fiber.Ctx) error {
	ctx := c.Context()

	activeProvider, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyActiveLLMProvider)
	if activeProvider == "" {
		activeProvider = "agy"
	}

	// Build provider info
	providers := []models.LLMProviderInfo{}
	for _, p := range models.LLMProviders {
		if p.ID == "agy" {
			providers = append(providers, models.LLMProviderInfo{
				ID:        p.ID,
				Name:      p.Name,
				Model:     "agy-acp",
				HasAPIKey: true,
				IsActive:  p.ID == activeProvider,
			})
			continue
		}
		var apiKeyKey, modelKey string
		switch p.ID {
		case "grok":
			apiKeyKey = models.SettingKeyGrokAPIKey
			modelKey = models.SettingKeyGrokModel
		case "perplexity":
			apiKeyKey = models.SettingKeyPerplexityAPIKey
			modelKey = models.SettingKeyPerplexityModel
		}

		apiKey, _ := h.settingsRepo.GetValue(ctx, apiKeyKey)
		model, _ := h.settingsRepo.GetValue(ctx, modelKey)

		providers = append(providers, models.LLMProviderInfo{
			ID:        p.ID,
			Name:      p.Name,
			Model:     model,
			HasAPIKey: apiKey != "",
			IsActive:  p.ID == activeProvider,
		})
	}

	return c.JSON(models.LLMConfigResponse{
		ActiveProvider: activeProvider,
		Providers:      providers,
	})
}

// GetAdminLLMConfig returns full LLM config for admin (includes API keys)
func (h *SettingsHandler) GetAdminLLMConfig(c *fiber.Ctx) error {
	ctx := c.Context()

	activeProvider, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyActiveLLMProvider)
	if activeProvider == "" {
		activeProvider = "agy"
	}

	providers := []models.AdminLLMProviderInfo{}
	for _, p := range models.LLMProviders {
		if p.ID == "agy" {
			providers = append(providers, models.AdminLLMProviderInfo{
				ID:     p.ID,
				Name:   p.Name,
				APIKey: "local-acp",
				Model:  "agy-acp",
			})
			continue
		}
		var apiKeyKey, modelKey string
		switch p.ID {
		case "grok":
			apiKeyKey = models.SettingKeyGrokAPIKey
			modelKey = models.SettingKeyGrokModel
		case "perplexity":
			apiKeyKey = models.SettingKeyPerplexityAPIKey
			modelKey = models.SettingKeyPerplexityModel
		}

		apiKey, _ := h.settingsRepo.GetValue(ctx, apiKeyKey)
		model, _ := h.settingsRepo.GetValue(ctx, modelKey)

		info := models.AdminLLMProviderInfo{
			ID:     p.ID,
			Name:   p.Name,
			APIKey: apiKey,
			Model:  model,
		}

		providers = append(providers, info)
	}

	// Get Gemini settings
	geminiKey, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyGeminiAPIKey)
	geminiFlashcardModel, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyGeminiFlashcardModel)
	geminiExamModel, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyGeminiExamModel)

	return c.JSON(models.AdminLLMConfigResponse{
		ActiveProvider:       activeProvider,
		Providers:            providers,
		GeminiAPIKey:         geminiKey,
		GeminiFlashcardModel: geminiFlashcardModel,
		GeminiExamModel:      geminiExamModel,
	})
}

// UpdateLLMProvider updates a specific provider's settings (admin only)
func (h *SettingsHandler) UpdateLLMProvider(c *fiber.Ctx) error {
	providerID := c.Params("provider")
	adminID := c.Locals("userID").(string)
	ctx := c.Context()

	var req struct {
		APIKey string `json:"api_key"`
		Model  string `json:"model"`
	}

	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	// Determine setting keys based on provider
	var apiKeyKey, modelKey string
	switch providerID {
	case "grok":
		apiKeyKey = models.SettingKeyGrokAPIKey
		modelKey = models.SettingKeyGrokModel
	case "perplexity":
		apiKeyKey = models.SettingKeyPerplexityAPIKey
		modelKey = models.SettingKeyPerplexityModel
	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid provider",
		})
	}

	// Update API key if provided
	if req.APIKey != "" {
		if err := h.settingsRepo.Set(ctx, apiKeyKey, req.APIKey, providerID+" API Key", &adminID); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "Failed to update API key",
			})
		}
	}

	// Update model if provided
	if req.Model != "" {
		if err := h.settingsRepo.Set(ctx, modelKey, req.Model, providerID+" Model", &adminID); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "Failed to update model",
			})
		}
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Provider settings updated",
	})
}

// SetActiveProvider sets the active LLM provider (admin only)
func (h *SettingsHandler) SetActiveProvider(c *fiber.Ctx) error {
	adminID := c.Locals("userID").(string)
	ctx := c.Context()

	var req struct {
		Provider string `json:"provider" validate:"required,oneof=agy grok perplexity"`
	}

	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	// Validate provider
	validProviders := map[string]bool{"agy": true, "grok": true, "perplexity": true}
	if !validProviders[req.Provider] {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid provider",
		})
	}

	if err := h.settingsRepo.Set(ctx, models.SettingKeyActiveLLMProvider, req.Provider, "Active LLM Provider", &adminID); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to set active provider",
		})
	}

	return c.JSON(fiber.Map{
		"success":         true,
		"active_provider": req.Provider,
	})
}

// UpdateGeminiKey updates the Gemini settings (admin only)
func (h *SettingsHandler) UpdateGeminiKey(c *fiber.Ctx) error {
	adminID := c.Locals("userID").(string)
	ctx := c.Context()

	var req struct {
		APIKey         string `json:"api_key"`
		FlashcardModel string `json:"flashcard_model"`
		ExamModel      string `json:"exam_model"`
	}

	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	// Update API key if provided
	if req.APIKey != "" {
		if err := h.settingsRepo.Set(ctx, models.SettingKeyGeminiAPIKey, req.APIKey, "Gemini API Key", &adminID); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "Failed to update Gemini API key",
			})
		}
	}

	// Update flashcard model if provided
	if req.FlashcardModel != "" {
		if err := h.settingsRepo.Set(ctx, models.SettingKeyGeminiFlashcardModel, req.FlashcardModel, "Gemini Flashcard Model", &adminID); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "Failed to update Gemini flashcard model",
			})
		}
	}

	// Update exam model if provided
	if req.ExamModel != "" {
		if err := h.settingsRepo.Set(ctx, models.SettingKeyGeminiExamModel, req.ExamModel, "Gemini Exam Paper Model", &adminID); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "Failed to update Gemini exam model",
			})
		}
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Gemini settings updated",
	})
}

// ProxyLLM proxies requests to the configured LLM provider
func (h *SettingsHandler) ProxyLLM(c *fiber.Ctx) error {
	ctx := c.Context()

	// Get LLM config
	provider, apiKey, model, baseURL, err := h.settingsRepo.GetLLMConfig(ctx)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get LLM configuration",
		})
	}

	// Parse request
	var req models.LLMRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	if provider == "agy" {
		if h.acpClient == nil {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
				"error":    "Antigravity ACP client not initialized",
				"provider": provider,
			})
		}
		var sysParts, userParts []string
		for _, m := range req.Messages {
			if m.Role == "system" {
				sysParts = append(sysParts, m.Content)
			} else {
				userParts = append(userParts, m.Content)
			}
		}
		reply, usage, err := h.acpClient.PromptStream(ctx, strings.Join(sysParts, "\n\n"), strings.Join(userParts, "\n\n"), nil)
		if err != nil {
			return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{
				"error":    err.Error(),
				"provider": provider,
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

	if apiKey == "" {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"error":    "LLM API key not configured",
			"provider": provider,
		})
	}

	// Build request body for OpenAI-compatible API
	requestBody := map[string]interface{}{
		"model":    model,
		"messages": req.Messages,
	}

	if req.Temperature > 0 {
		requestBody["temperature"] = req.Temperature
	}
	if req.MaxTokens > 0 {
		requestBody["max_tokens"] = req.MaxTokens
	}

	bodyBytes, err := json.Marshal(requestBody)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to marshal request",
		})
	}

	// Make request to LLM provider
	llmReq, err := http.NewRequestWithContext(ctx, "POST", baseURL+"/chat/completions", bytes.NewBuffer(bodyBytes))
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to create request",
		})
	}

	llmReq.Header.Set("Content-Type", "application/json")
	llmReq.Header.Set("Authorization", "Bearer "+apiKey)

	client := &http.Client{}
	resp, err := client.Do(llmReq)
	if err != nil {
		return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{
			"error":    "Failed to connect to LLM provider",
			"provider": provider,
		})
	}
	defer resp.Body.Close()

	// Read response
	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to read LLM response",
		})
	}

	// Return response with original status code
	c.Set("Content-Type", "application/json")
	return c.Status(resp.StatusCode).Send(respBody)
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
	ctx := context.Background()

	provider, apiKey, model, baseURL, err := h.settingsRepo.GetLLMConfig(c.Context())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get LLM configuration",
		})
	}

	var req models.LLMRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	if provider != "agy" && apiKey == "" {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"error":    "LLM API key not configured",
			"provider": provider,
		})
	}

	c.Set("Content-Type", "text/event-stream")
	c.Set("Cache-Control", "no-cache")
	c.Set("Connection", "keep-alive")

	c.Context().SetBodyStreamWriter(func(w *bufio.Writer) {
		if provider == "agy" {
			if h.acpClient == nil {
				writeSSEEvent(w, "error", fiber.Map{"error": "Antigravity ACP client not initialized"})
				return
			}
			var sysParts, userParts []string
			for _, m := range req.Messages {
				if m.Role == "system" {
					sysParts = append(sysParts, m.Content)
				} else {
					userParts = append(userParts, m.Content)
				}
			}
			reply, usage, err := h.acpClient.PromptStream(ctx, strings.Join(sysParts, "\n\n"), strings.Join(userParts, "\n\n"), func(ev acp.ProgressEvent) {
				writeSSEEvent(w, "progress", ev)
			})
			if err != nil {
				writeSSEEvent(w, "error", fiber.Map{"error": err.Error()})
				return
			}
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
			return
		}

		writeSSEEvent(w, "progress", acp.ProgressEvent{
			Stage:   "generating",
			Message: "Calling " + provider + "...",
		})

		requestBody := map[string]interface{}{
			"model":    model,
			"messages": req.Messages,
		}
		if req.Temperature > 0 {
			requestBody["temperature"] = req.Temperature
		}
		if req.MaxTokens > 0 {
			requestBody["max_tokens"] = req.MaxTokens
		}
		bodyBytes, err := json.Marshal(requestBody)
		if err != nil {
			writeSSEEvent(w, "error", fiber.Map{"error": "Failed to marshal request"})
			return
		}
		llmReq, err := http.NewRequestWithContext(ctx, "POST", baseURL+"/chat/completions", bytes.NewBuffer(bodyBytes))
		if err != nil {
			writeSSEEvent(w, "error", fiber.Map{"error": "Failed to create request"})
			return
		}
		llmReq.Header.Set("Content-Type", "application/json")
		llmReq.Header.Set("Authorization", "Bearer "+apiKey)

		resp, err := (&http.Client{}).Do(llmReq)
		if err != nil {
			writeSSEEvent(w, "error", fiber.Map{"error": "Failed to connect to LLM provider"})
			return
		}
		defer resp.Body.Close()

		respBody, err := io.ReadAll(resp.Body)
		if err != nil {
			writeSSEEvent(w, "error", fiber.Map{"error": "Failed to read LLM response"})
			return
		}
		if resp.StatusCode >= 400 {
			writeSSEEvent(w, "error", fiber.Map{"error": string(respBody)})
			return
		}

		var parsed json.RawMessage = respBody
		writeSSEEvent(w, "done", parsed)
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

// GetGeminiKey returns the Gemini settings (for authenticated users)
// This is needed for client-side Gemini Live API
func (h *SettingsHandler) GetGeminiKey(c *fiber.Ctx) error {
	ctx := c.Context()

	geminiKey, err := h.settingsRepo.GetValue(ctx, models.SettingKeyGeminiAPIKey)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to get Gemini API key",
		})
	}

	if geminiKey == "" {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Gemini API key not configured",
		})
	}

	flashcardModel, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyGeminiFlashcardModel)
	if flashcardModel == "" {
		flashcardModel = "gemini-2.0-flash" // Default model
	}

	examModel, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyGeminiExamModel)
	if examModel == "" {
		examModel = flashcardModel // Fall back to flashcard model
	}

	return c.JSON(fiber.Map{
		"api_key":         geminiKey,
		"flashcard_model": flashcardModel,
		"exam_model":      examModel,
	})
}
