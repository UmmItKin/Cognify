package models

import "time"

type SystemSetting struct {
	ID          string    `json:"id" bson:"_id"`
	Key         string    `json:"key" bson:"key"`
	Value       string    `json:"value,omitempty" bson:"value"`
	Description string    `json:"description" bson:"description"`
	UpdatedBy   *string   `json:"updated_by,omitempty" bson:"updated_by,omitempty"`
	CreatedAt   time.Time `json:"created_at" bson:"created_at"`
	UpdatedAt   time.Time `json:"updated_at" bson:"updated_at"`
}

const (
	SettingKeyGrokAPIKey        = "grok_api_key"
	SettingKeyGrokModel         = "grok_model"
	SettingKeyPerplexityAPIKey  = "perplexity_api_key"
	SettingKeyPerplexityModel   = "perplexity_model"
	SettingKeyActiveLLMProvider = "active_llm_provider"
)

type LLMProvider struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	BaseURL string `json:"base_url"`
}

var LLMProviders = []LLMProvider{
	{ID: "agy", Name: "Antigravity ACP", BaseURL: "local://agy-acp"},
	{ID: "grok", Name: "Grok AI", BaseURL: "https://api.x.ai/v1"},
	{ID: "perplexity", Name: "Perplexity", BaseURL: "https://api.perplexity.ai"},
}

type UpdateSettingRequest struct {
	Value       string `json:"value" validate:"required"`
	Description string `json:"description"`
}

type LLMConfigResponse struct {
	ActiveProvider string            `json:"active_provider"`
	Providers      []LLMProviderInfo `json:"providers"`
}

type LLMProviderInfo struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Model     string `json:"model"`
	HasAPIKey bool   `json:"has_api_key"`
	IsActive  bool   `json:"is_active"`
}

type AdminLLMConfigResponse struct {
	ActiveProvider string                 `json:"active_provider"`
	Providers      []AdminLLMProviderInfo `json:"providers"`
}

type AdminLLMProviderInfo struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	APIKey string `json:"api_key"`
	Model  string `json:"model"`
}

type LLMRequest struct {
	Messages    []LLMMessage `json:"messages" validate:"required,min=1"`
	Mode        string       `json:"mode,omitempty"`
	InputText   string       `json:"input_text,omitempty"`
	Temperature float64      `json:"temperature"`
	MaxTokens   int          `json:"max_tokens"`
}

type LLMMessage struct {
	Role    string `json:"role" validate:"required,oneof=system user assistant"`
	Content string `json:"content" validate:"required"`
}
