export type Provider = "agy"

export function getActiveConfig(): { provider: Provider; providerName: string } {
  return { provider: "agy", providerName: "Antigravity ACP" }
}

export function hasAuthToken(): boolean {
  return true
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

export interface LocalSkill {
  name: string
  description: string
  path: string
  content: string
}

interface WailsApp {
  RunPrompt(
    systemPrompt: string,
    userContent: string,
    mode: string,
    inputText: string
  ): Promise<{ content: string; usage?: TokenUsage }>
  CancelPrompt(): Promise<void>
  GetQuota(): Promise<AgyUsageResponse>
  ListLocalSkills(): Promise<LocalSkill[]>
}

interface WailsRuntime {
  EventsOn(eventName: string, callback: (data: unknown) => void): () => void
}

function wailsApp(): WailsApp {
  const app = (window as unknown as { go?: { main?: { App?: WailsApp } } }).go?.main?.App
  if (!app) {
    throw new Error("Desktop backend is not ready")
  }
  return app
}

export async function getAgyUsage(): Promise<AgyUsageResponse> {
  return wailsApp().GetQuota()
}

export async function listLocalSkills(): Promise<LocalSkill[]> {
  return (await wailsApp().ListLocalSkills()) ?? []
}

export async function callLLMStream(
  systemPrompt: string,
  userContent: string,
  options?: {
    mode?: string
    inputText?: string
    temperature?: number
    signal?: AbortSignal
    onProgress?: (ev: LLMProgress) => void
  }
): Promise<{ choices?: { message?: { content?: string } }[]; usage?: TokenUsage }> {
  const app = wailsApp()
  const rt = (window as unknown as { runtime?: WailsRuntime }).runtime

  const unsubscribe = rt?.EventsOn("acp:progress", (ev) => {
    options?.onProgress?.(ev as LLMProgress)
  })

  const onAbort = () => {
    void app.CancelPrompt()
  }
  options?.signal?.addEventListener("abort", onAbort, { once: true })

  try {
    const res = await app.RunPrompt(
      systemPrompt,
      userContent,
      options?.mode ?? "",
      options?.inputText ?? userContent
    )
    if (options?.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError")
    }
    return {
      choices: [{ message: { content: res.content } }],
      usage: res.usage,
    }
  } finally {
    unsubscribe?.()
    options?.signal?.removeEventListener("abort", onAbort)
  }
}
