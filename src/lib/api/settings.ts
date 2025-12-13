/**
 * Settings API client
 * Handles LLM settings for admin and proxy calls for all users
 */

const API_URL = import.meta.env.PUBLIC_API_URL || "http://localhost:8081"

function getAuthHeader(): HeadersInit {
  const token = localStorage.getItem("auth-token")
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function settingsFetch(endpoint: string, options: RequestInit = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
      ...options.headers,
    },
  })
  return response
}

// Types
export interface LLMProviderInfo {
  id: string
  name: string
  model: string
  has_api_key: boolean
  is_active: boolean
}

export interface LLMConfigResponse {
  active_provider: string
  providers: LLMProviderInfo[]
}

export interface AdminLLMProviderInfo {
  id: string
  name: string
  api_key: string
  model: string
  base_url?: string
}

export interface AdminLLMConfigResponse {
  active_provider: string
  providers: AdminLLMProviderInfo[]
  gemini_api_key?: string
  gemini_flashcard_model?: string
  gemini_exam_model?: string
}

export interface LLMMessage {
  role: "system" | "user" | "assistant"
  content: string
}

export interface LLMRequest {
  messages: LLMMessage[]
  temperature?: number
  max_tokens?: number
}

// User endpoints (all authenticated users)

/**
 * Get LLM config (shows if API key is configured, not the actual key)
 */
export async function getLLMConfig(): Promise<LLMConfigResponse> {
  const response = await settingsFetch("/api/v1/settings/llm")
  const result = await response.json()

  if (!response.ok) {
    const message = typeof result.error === 'string' ? result.error : result.message || "Failed to get LLM config"
    throw new Error(message)
  }

  return result
}

/**
 * Get Gemini API key (for client-side Gemini Live API)
 */
export async function getGeminiKey(): Promise<string> {
  const response = await settingsFetch("/api/v1/settings/gemini")
  const result = await response.json()

  if (!response.ok) {
    const message = typeof result.error === 'string' ? result.error : result.message || "Failed to get Gemini key"
    throw new Error(message)
  }

  return result.api_key
}

/**
 * Call LLM through proxy (uses admin-configured API key)
 */
export async function callLLMProxy(request: LLMRequest): Promise<Response> {
  const response = await settingsFetch("/api/v1/llm/chat", {
    method: "POST",
    body: JSON.stringify(request),
  })

  return response
}

// Admin endpoints

/**
 * Get full LLM config including API keys (admin only)
 */
export async function getAdminLLMConfig(): Promise<AdminLLMConfigResponse> {
  const response = await settingsFetch("/api/v1/admin/settings/llm")
  const result = await response.json()

  if (!response.ok) {
    const message = typeof result.error === 'string' ? result.error : result.message || "Failed to get admin LLM config"
    throw new Error(message)
  }

  return result
}

/**
 * Set active LLM provider (admin only)
 */
export async function setActiveProvider(provider: string): Promise<void> {
  const response = await settingsFetch("/api/v1/admin/settings/llm/provider", {
    method: "PUT",
    body: JSON.stringify({ provider }),
  })

  if (!response.ok) {
    const result = await response.json()
    const message = typeof result.error === 'string' ? result.error : result.message || "Failed to set active provider"
    throw new Error(message)
  }
}

/**
 * Update a provider's settings (admin only)
 */
export async function updateLLMProvider(
  provider: string,
  settings: { api_key?: string; model?: string; base_url?: string }
): Promise<void> {
  const response = await settingsFetch(`/api/v1/admin/settings/llm/${provider}`, {
    method: "PUT",
    body: JSON.stringify(settings),
  })

  if (!response.ok) {
    const result = await response.json()
    const message = typeof result.error === 'string' ? result.error : result.message || "Failed to update provider"
    throw new Error(message)
  }
}

/**
 * Update Gemini settings (admin only)
 */
export async function updateGeminiSettings(
  apiKey: string, 
  flashcardModel: string,
  examModel?: string
): Promise<void> {
  const response = await settingsFetch("/api/v1/admin/settings/gemini", {
    method: "PUT",
    body: JSON.stringify({ 
      api_key: apiKey, 
      flashcard_model: flashcardModel,
      exam_model: examModel,
    }),
  })

  if (!response.ok) {
    const result = await response.json()
    const message = typeof result.error === 'string' ? result.error : result.message || "Failed to update Gemini settings"
    throw new Error(message)
  }
}

/**
 * Get Gemini flashcard model (for client-side Gemini API)
 */
export async function getGeminiFlashcardModel(): Promise<string> {
  const response = await settingsFetch("/api/v1/settings/gemini")
  const result = await response.json()

  if (!response.ok) {
    const message = typeof result.error === 'string' ? result.error : result.message || "Failed to get Gemini settings"
    throw new Error(message)
  }

  return result.flashcard_model || "gemini-2.0-flash"
}

/**
 * Get Gemini exam model (for client-side Gemini API)
 * Falls back to flashcard model if not set
 */
export async function getGeminiExamModel(): Promise<string> {
  const response = await settingsFetch("/api/v1/settings/gemini")
  const result = await response.json()

  if (!response.ok) {
    const message = typeof result.error === 'string' ? result.error : result.message || "Failed to get Gemini settings"
    throw new Error(message)
  }

  return result.exam_model || result.flashcard_model || "gemini-2.0-flash"
}
