/**
 * Unified API Configuration Manager
 * 
 * Centralized management for all LLM provider configurations.
 * No more magic strings scattered across the codebase.
 */

export type Provider = "grok" | "openai" | "deepseek" | "perplexity"

export interface ProviderConfig {
  apiKey: string
  model: string
  baseUrl: string
}

export interface ProviderInfo {
  name: string
  defaultModel: string
  defaultBaseUrl: string
  models: readonly { value: string; label: string }[]
}

// All provider metadata in one place
export const PROVIDERS: Record<Provider, ProviderInfo> = {
  grok: {
    name: "Grok AI",
    defaultModel: "grok-3-mini",
    defaultBaseUrl: "https://api.x.ai/v1/chat/completions",
    models: [
      { value: "grok-3", label: "grok-3" },
      { value: "grok-3-mini", label: "grok-3-mini" },
      { value: "grok-4-fast", label: "grok-4-fast (Web Search)" },
      { value: "grok-4-fast-reasoning", label: "grok-4-fast-reasoning" },
      { value: "grok-4-fast-non-reasoning", label: "grok-4-fast-non-reasoning" },
    ],
  },
  openai: {
    name: "OpenAI",
    defaultModel: "gpt-4o-mini",
    defaultBaseUrl: "https://api.openai.com/v1/chat/completions",
    models: [
      { value: "claude-opus-4-5-20251101", label: "Claude Opus 4.5" },
      { value: "gpt-5.1", label: "GPT-5.1" },
      { value: "gpt-5.1-pro", label: "GPT-5.1 Pro" },
      { value: "gpt-5", label: "GPT-5" },
      { value: "o4-mini", label: "o4-mini" },
      { value: "o3-mini", label: "o3-mini" },
      { value: "gpt-4.1", label: "GPT-4.1" },
      { value: "gpt-4o", label: "GPT-4o" },
      { value: "gpt-4o-mini", label: "GPT-4o Mini" },
      { value: "gpt-4-turbo", label: "GPT-4 Turbo" },
      { value: "gpt-3.5-turbo", label: "GPT-3.5 Turbo" },
    ],
  },
  deepseek: {
    name: "DeepSeek",
    defaultModel: "deepseek-chat",
    defaultBaseUrl: "https://api.deepseek.com/chat/completions",
    models: [
      { value: "deepseek-chat", label: "DeepSeek Chat (Recommended)" },
      { value: "deepseek-reasoner", label: "DeepSeek Reasoner" },
    ],
  },
  perplexity: {
    name: "Perplexity",
    defaultModel: "sonar",
    defaultBaseUrl: "https://api.perplexity.ai/chat/completions",
    models: [
      { value: "sonar", label: "Sonar (Recommended)" },
      { value: "sonar-pro", label: "Sonar Pro" },
      { value: "sonar-reasoning", label: "Sonar Reasoning" },
      { value: "sonar-reasoning-pro", label: "Sonar Reasoning Pro" },
    ],
  },
} as const

// Storage keys - single source of truth
const STORAGE_KEYS = {
  priority: "api-priority",
  apiKey: (p: Provider) => `${p}-api-key`,
  model: (p: Provider) => `${p}-model`,
  baseUrl: (p: Provider) => `${p}-base-url`,
  useCustomUrl: "use-custom-url",
} as const

/**
 * Get the currently active provider
 */
export function getActiveProvider(): Provider {
  const stored = localStorage.getItem(STORAGE_KEYS.priority)
  if (stored && stored in PROVIDERS) {
    return stored as Provider
  }
  return "grok"
}

/**
 * Set the active provider
 */
export function setActiveProvider(provider: Provider): void {
  localStorage.setItem(STORAGE_KEYS.priority, provider)
}

/**
 * Get configuration for a specific provider
 */
export function getProviderConfig(provider: Provider): ProviderConfig {
  const info = PROVIDERS[provider]
  
  let baseUrl = localStorage.getItem(STORAGE_KEYS.baseUrl(provider)) || info.defaultBaseUrl
  
  // Special case: OpenAI custom URL
  if (provider === "openai") {
    const useCustom = localStorage.getItem(STORAGE_KEYS.useCustomUrl) === "true"
    const customUrl = localStorage.getItem(STORAGE_KEYS.baseUrl(provider))
    if (useCustom && customUrl) {
      baseUrl = customUrl
    }
  }
  
  return {
    apiKey: localStorage.getItem(STORAGE_KEYS.apiKey(provider)) || "",
    model: localStorage.getItem(STORAGE_KEYS.model(provider)) || info.defaultModel,
    baseUrl,
  }
}

/**
 * Save configuration for a specific provider
 */
export function setProviderConfig(provider: Provider, config: Partial<ProviderConfig>): void {
  if (config.apiKey !== undefined) {
    localStorage.setItem(STORAGE_KEYS.apiKey(provider), config.apiKey)
  }
  if (config.model !== undefined) {
    localStorage.setItem(STORAGE_KEYS.model(provider), config.model)
  }
  if (config.baseUrl !== undefined) {
    localStorage.setItem(STORAGE_KEYS.baseUrl(provider), config.baseUrl)
  }
}

/**
 * Get/set OpenAI custom URL flag
 */
export function getUseCustomUrl(): boolean {
  return localStorage.getItem(STORAGE_KEYS.useCustomUrl) === "true"
}

export function setUseCustomUrl(use: boolean): void {
  localStorage.setItem(STORAGE_KEYS.useCustomUrl, String(use))
}

/**
 * Get the active provider's configuration
 */
export function getActiveConfig(): ProviderConfig & { provider: Provider; providerName: string } {
  const provider = getActiveProvider()
  const config = getProviderConfig(provider)
  return {
    ...config,
    provider,
    providerName: PROVIDERS[provider].name,
  }
}

/**
 * Check if the active provider has a valid API key
 * NOTE: This now checks the server-side configuration when authenticated
 */
export function hasValidApiKey(provider?: Provider): boolean {
  // If authenticated, we assume server has API keys configured
  // The actual check happens on the server
  const token = localStorage.getItem("auth-token")
  if (token) {
    return true // Let the server handle it
  }
  
  // Fallback to localStorage check for unauthenticated users (shouldn't happen)
  const p = provider ?? getActiveProvider()
  const config = getProviderConfig(p)
  return config.apiKey.length > 0
}

const API_URL = import.meta.env.PUBLIC_API_URL || "http://localhost:8081"

/**
 * Make an API request through the backend proxy
 * Uses server-configured API keys (admin-managed)
 */
export async function callLLM(
  systemPrompt: string,
  userContent: string,
  options?: { temperature?: number; stream?: boolean }
): Promise<Response> {
  const token = localStorage.getItem("auth-token")
  
  if (!token) {
    throw new Error("Please login to use AI features")
  }
  
  return fetch(`${API_URL}/api/v1/llm/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
      temperature: options?.temperature ?? 0.7,
    }),
  })
}

/**
 * Legacy: Make direct API request (for backwards compatibility)
 * Uses localStorage API keys - only use if not authenticated
 */
export async function callLLMDirect(
  systemPrompt: string,
  userContent: string,
  options?: { temperature?: number; stream?: boolean }
): Promise<Response> {
  const { apiKey, model, baseUrl, providerName } = getActiveConfig()
  
  if (!apiKey) {
    throw new Error(`Please set your ${providerName} API key in Settings first`)
  }
  
  return fetch(baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
      temperature: options?.temperature ?? 0.7,
      stream: options?.stream ?? false,
    }),
  })
}
