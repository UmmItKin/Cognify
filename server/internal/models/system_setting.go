package models

import "time"

// SystemSetting represents a system-wide setting
type SystemSetting struct {
	ID          string    `json:"id"`
	Key         string    `json:"key"`
	Value       string    `json:"value,omitempty"` // Omit for sensitive data in lists
	Description string    `json:"description"`
	UpdatedBy   *string   `json:"updated_by,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// Known setting keys
const (
	SettingKeyGrokAPIKey            = "grok_api_key"
	SettingKeyGrokModel             = "grok_model"
	SettingKeyOpenAIAPIKey          = "openai_api_key"
	SettingKeyOpenAIModel           = "openai_model"
	SettingKeyOpenAIBaseURL         = "openai_base_url"
	SettingKeyDeepSeekAPIKey        = "deepseek_api_key"
	SettingKeyDeepSeekModel         = "deepseek_model"
	SettingKeyPerplexityAPIKey      = "perplexity_api_key"
	SettingKeyPerplexityModel       = "perplexity_model"
	SettingKeyGeminiAPIKey          = "gemini_api_key"
	SettingKeyGeminiFlashcardModel  = "gemini_flashcard_model"
	SettingKeyGeminiExamModel       = "gemini_exam_model"
	SettingKeyActiveLLMProvider     = "active_llm_provider" // grok, openai, deepseek, perplexity
)

// LLMProvider represents a provider configuration
type LLMProvider struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	BaseURL string `json:"base_url"`
}

// LLMProviders list
var LLMProviders = []LLMProvider{
	{ID: "grok", Name: "Grok AI", BaseURL: "https://api.x.ai/v1"},
	{ID: "openai", Name: "OpenAI", BaseURL: "https://api.openai.com/v1"},
	{ID: "deepseek", Name: "DeepSeek", BaseURL: "https://api.deepseek.com/v1"},
	{ID: "perplexity", Name: "Perplexity", BaseURL: "https://api.perplexity.ai"},
}

// UpdateSettingRequest represents request to update a setting
type UpdateSettingRequest struct {
	Value       string `json:"value" validate:"required"`
	Description string `json:"description"`
}

// LLMConfigResponse represents the LLM config for frontend (without API keys)
type LLMConfigResponse struct {
	ActiveProvider string            `json:"active_provider"`
	Providers      []LLMProviderInfo `json:"providers"`
}

// LLMProviderInfo for frontend display
type LLMProviderInfo struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Model      string `json:"model"`
	HasAPIKey  bool   `json:"has_api_key"`
	IsActive   bool   `json:"is_active"`
}

// AdminLLMConfigResponse represents full config for admin
type AdminLLMConfigResponse struct {
	ActiveProvider       string                 `json:"active_provider"`
	Providers            []AdminLLMProviderInfo `json:"providers"`
	GeminiAPIKey         string                 `json:"gemini_api_key,omitempty"`
	GeminiFlashcardModel string                 `json:"gemini_flashcard_model,omitempty"`
	GeminiExamModel      string                 `json:"gemini_exam_model,omitempty"`
}

// AdminLLMProviderInfo for admin display (includes keys)
type AdminLLMProviderInfo struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	APIKey  string `json:"api_key"`
	Model   string `json:"model"`
	BaseURL string `json:"base_url,omitempty"` // Only for OpenAI-compatible
}

// LLMRequest represents a request to call LLM
type LLMRequest struct {
	Messages    []LLMMessage `json:"messages" validate:"required,min=1"`
	Temperature float64      `json:"temperature"`
	MaxTokens   int          `json:"max_tokens"`
}

// LLMMessage represents a chat message
type LLMMessage struct {
	Role    string `json:"role" validate:"required,oneof=system user assistant"`
	Content string `json:"content" validate:"required"`
}
