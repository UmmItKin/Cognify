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
	ctx := c.Context()

	activeProvider, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyActiveLLMProvider)
	if activeProvider == "" {
		activeProvider = "agy"
	}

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

	return c.JSON(models.AdminLLMConfigResponse{
		ActiveProvider: activeProvider,
		Providers:      providers,
	})
}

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

	if req.APIKey != "" {
		if err := h.settingsRepo.Set(ctx, apiKeyKey, req.APIKey, providerID+" API Key", &adminID); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "Failed to update API key",
			})
		}
	}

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

func (h *SettingsHandler) ProxyLLM(c *fiber.Ctx) error {
	ctx := c.Context()

	provider, apiKey, model, baseURL, err := h.settingsRepo.GetLLMConfig(ctx)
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

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to read LLM response",
		})
	}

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
	userID, _ := c.Locals("userID").(string)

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
			h.saveHistory(ctx, userID, req, provider, reply, usage)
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
		var completion struct {
			Choices []struct {
				Message struct {
					Content string `json:"content"`
				} `json:"message"`
			} `json:"choices"`
		}
		if json.Unmarshal(respBody, &completion) == nil && len(completion.Choices) > 0 {
			h.saveHistory(ctx, userID, req, provider, completion.Choices[0].Message.Content, nil)
		}
		writeSSEEvent(w, "done", parsed)
	})

	return nil
}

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
