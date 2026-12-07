import { API_BASE_URL as API_URL } from "./base"

/**
 * Text tools talk to the backend LLM proxy, which holds the API key in
 * `system_settings`. The browser never sees it.
 *
 * This file used to carry a parallel localStorage provider layer
 * (`getProviderConfig` / `setProviderConfig` / `callLLMDirect` and friends) for
 * an unauthenticated path that no longer exists — every caller goes through
 * `callLLM`. That layer had no readers and is gone.
 */

export type Provider = "agy" | "grok" | "perplexity"

const PROVIDER_NAMES: Record<Provider, string> = {
  agy: "Antigravity ACP",
  grok: "Grok AI",
  perplexity: "Perplexity",
}

/** Which provider the UI names in its error messages. */
export function getActiveConfig(): { provider: Provider; providerName: string } {
  const stored = localStorage.getItem("api-priority")
  const provider: Provider =
    stored === "perplexity" ? "perplexity" : stored === "grok" ? "grok" : "agy"
  return { provider, providerName: PROVIDER_NAMES[provider] }
}

/**
 * The key lives on the server, so the only thing the client can check is
 * whether it is authenticated enough to reach the proxy.
 */
export function hasValidApiKey(): boolean {
  return localStorage.getItem("auth-token") !== null
}

export interface LLMProgress {
  stage: "starting" | "session" | "thinking" | "generating" | string
  message: string
  chars?: number
}

export interface TokenUsage {
  inputTokens: number
  outputTokens: number
  thoughtTokens: number
  cachedReadTokens: number
  totalTokens: number
}

export interface QuotaBucket {
  id: string
  name: string
  description?: string
  window: string
  remaining_fraction: number
  reset_time: string
}

export interface QuotaGroup {
  name: string
  description: string
  buckets: QuotaBucket[]
}

export interface AgyUsageResponse {
  description: string
  groups: QuotaGroup[]
}

export async function getAgyUsage(): Promise<AgyUsageResponse> {
  const token = localStorage.getItem("auth-token")
  if (!token) {
    throw new Error("Please login to view quota")
  }
  const response = await fetch(`${API_URL}/api/v1/llm/usage`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) {
    throw new Error(await response.text())
  }
  return response.json()
}

export async function callLLMStream(
  systemPrompt: string,
  userContent: string,
  options?: {
    temperature?: number
    signal?: AbortSignal
    onProgress?: (ev: LLMProgress) => void
  }
): Promise<{ choices?: { message?: { content?: string } }[]; usage?: TokenUsage }> {
  const token = localStorage.getItem("auth-token")
  if (!token) {
    throw new Error("Please login to use AI features")
  }

  const response = await fetch(`${API_URL}/api/v1/llm/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    signal: options?.signal,
    body: JSON.stringify({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
      temperature: options?.temperature ?? 0.7,
    }),
  })

  if (!response.ok || !response.body) {
    throw new Error(await response.text())
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  let eventName = ""
  let finalData: { choices?: { message?: { content?: string } }[]; usage?: TokenUsage } | null = null

  while (true) {
    const { value, done } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""

    for (const rawLine of lines) {
      const line = rawLine.trimEnd()
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim()
      } else if (line.startsWith("data:")) {
        const jsonStr = line.slice(5).trim()
        if (!jsonStr) continue
        const parsed = JSON.parse(jsonStr)
        if (eventName === "progress") {
          options?.onProgress?.(parsed as LLMProgress)
        } else if (eventName === "error") {
          throw new Error(parsed.error || "AI service error")
        } else if (eventName === "done") {
          finalData = parsed
        }
      } else if (line === "") {
        eventName = ""
      }
    }
  }

  if (!finalData) {
    throw new Error("Stream ended without a response")
  }
  return finalData
}

export async function callLLM(
  systemPrompt: string,
  userContent: string,
  options?: { temperature?: number }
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
