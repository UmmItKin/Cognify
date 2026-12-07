/**
 * Settings API client
 * Handles LLM settings for admin and proxy calls for all users
 */

import { API_BASE_URL as API_URL } from "./base"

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
