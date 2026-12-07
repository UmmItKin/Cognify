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
