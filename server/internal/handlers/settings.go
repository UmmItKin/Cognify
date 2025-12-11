package handlers

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"

	"github.com/UmmItKin/humanizeAI/server/internal/models"
	"github.com/UmmItKin/humanizeAI/server/internal/repository"
)

// SettingsHandler handles system settings endpoints
type SettingsHandler struct {
	settingsRepo *repository.SystemSettingRepository
}

// NewSettingsHandler creates a new settings handler
func NewSettingsHandler(settingsRepo *repository.SystemSettingRepository) *SettingsHandler {
	return &SettingsHandler{settingsRepo: settingsRepo}
}

// GetLLMConfig returns the LLM configuration (for all authenticated users)
// Only returns if API key is configured, not the actual key
func (h *SettingsHandler) GetLLMConfig(c *fiber.Ctx) error {
	ctx := c.Context()

	activeProvider, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyActiveLLMProvider)
	if activeProvider == "" {
		activeProvider = "grok"
	}

	// Build provider info
	providers := []models.LLMProviderInfo{}
	for _, p := range models.LLMProviders {
		var apiKeyKey, modelKey string
		switch p.ID {
		case "grok":
			apiKeyKey = models.SettingKeyGrokAPIKey
			modelKey = models.SettingKeyGrokModel
		case "openai":
			apiKeyKey = models.SettingKeyOpenAIAPIKey
			modelKey = models.SettingKeyOpenAIModel
		case "deepseek":
			apiKeyKey = models.SettingKeyDeepSeekAPIKey
			modelKey = models.SettingKeyDeepSeekModel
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
		activeProvider = "grok"
	}

	providers := []models.AdminLLMProviderInfo{}
	for _, p := range models.LLMProviders {
		var apiKeyKey, modelKey string
		switch p.ID {
		case "grok":
			apiKeyKey = models.SettingKeyGrokAPIKey
			modelKey = models.SettingKeyGrokModel
		case "openai":
			apiKeyKey = models.SettingKeyOpenAIAPIKey
			modelKey = models.SettingKeyOpenAIModel
		case "deepseek":
			apiKeyKey = models.SettingKeyDeepSeekAPIKey
			modelKey = models.SettingKeyDeepSeekModel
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

		// Add base URL for OpenAI
		if p.ID == "openai" {
			baseURL, _ := h.settingsRepo.GetValue(ctx, models.SettingKeyOpenAIBaseURL)
			info.BaseURL = baseURL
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
	adminID := c.Locals("userID").(uuid.UUID).String()
	ctx := c.Context()

	var req struct {
		APIKey  string `json:"api_key"`
		Model   string `json:"model"`
		BaseURL string `json:"base_url,omitempty"` // Only for OpenAI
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
	case "openai":
		apiKeyKey = models.SettingKeyOpenAIAPIKey
		modelKey = models.SettingKeyOpenAIModel
	case "deepseek":
		apiKeyKey = models.SettingKeyDeepSeekAPIKey
		modelKey = models.SettingKeyDeepSeekModel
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

	// Update base URL for OpenAI
	if providerID == "openai" && req.BaseURL != "" {
		if err := h.settingsRepo.Set(ctx, models.SettingKeyOpenAIBaseURL, req.BaseURL, "OpenAI Base URL", &adminID); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "Failed to update base URL",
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
	adminID := c.Locals("userID").(uuid.UUID).String()
	ctx := c.Context()

	var req struct {
		Provider string `json:"provider" validate:"required,oneof=grok openai deepseek perplexity"`
	}

	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	// Validate provider
	validProviders := map[string]bool{"grok": true, "openai": true, "deepseek": true, "perplexity": true}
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
	adminID := c.Locals("userID").(uuid.UUID).String()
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

	if apiKey == "" {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"error":    "LLM API key not configured",
			"provider": provider,
		})
	}

	// Parse request
	var req models.LLMRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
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
