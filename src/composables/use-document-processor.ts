import { ref } from "vue"
import { toast } from "vue-sonner"
import { callLLMStream, getActiveConfig, hasValidApiKey, type TokenUsage } from "@/lib/api/config"

export interface Transformation {
  original: string
  replacement: string
  reason: string
}

export interface DiffSegment {
  type: "unchanged" | "removed" | "added"
  text: string
  reason?: string
}

export interface DocumentResult {
  processedText: string
  changesCount?: number
  transformations: Transformation[]
  diffSegments: DiffSegment[]
  error?: string
}

export interface ShortenAnalysis {
  currentWords: number
  targetWords: number
  reductionPercent: number
  feasibility: "easy" | "moderate" | "difficult" | "impossible"
  explanation: string
}

export interface ShortenResult {
  analysis: ShortenAnalysis
  warning: string | null
  shortenedText: string | null
  actualWords: number
  preservedElements: string[]
  removedElements: string[]
  suggestions: string | null
  error?: string
}

interface Options {
  onSuccess?: (input: string, output: string, mode: string) => void
}

/**
 * Ported from the React hook of the same name. Unlike use-auth this is
 * per-caller state, not a singleton — each call gets its own refs, matching the
 * hook's behaviour.
 */
export function useDocumentProcessor(options?: Options) {
  const isLoading = ref(false)
  const diffResult = ref<DocumentResult | null>(null)
  const shortenResult = ref<ShortenResult | null>(null)
  const outputText = ref("")
  const lastUsage = ref<TokenUsage | null>(null)
  const progress = ref<{
    stage: string
    message: string
    chars: number
    elapsedMs: number
    logs: string[]
  } | null>(null)

  let abortController: AbortController | null = null
  let timer: ReturnType<typeof setInterval> | null = null

  function reset() {
    diffResult.value = null
    shortenResult.value = null
    outputText.value = ""
    lastUsage.value = null
  }

  function cancel() {
    abortController?.abort()
  }

  async function process(
    inputText: string,
    systemPrompt: string,
    mode: string,
    isReductionMode = false,
    isPlainTextMode = false
  ): Promise<boolean> {
    if (!inputText.trim()) {
      toast.warning("Please enter some text to process")
      return false
    }

    if (!hasValidApiKey()) {
      const { providerName } = getActiveConfig()
      toast.error(`Please set your ${providerName} API key in Settings first`)
      return false
    }

    isLoading.value = true
    reset()

    const startedAt = Date.now()
    progress.value = {
      stage: "starting",
      message: "Connecting to AI service...",
      chars: 0,
      elapsedMs: 0,
      logs: ["Connecting to AI service..."],
    }
    abortController = new AbortController()
    timer = setInterval(() => {
      if (progress.value) {
        progress.value = { ...progress.value, elapsedMs: Date.now() - startedAt }
      }
    }, 200)

    try {
      const data = await callLLMStream(systemPrompt, inputText, {
        temperature: 0.7,
        signal: abortController.signal,
        onProgress: (ev) => {
          const prevLogs = progress.value?.logs ?? []
          const nextLogs =
            prevLogs[prevLogs.length - 1] === ev.message
              ? prevLogs
              : [...prevLogs, ev.message]
          progress.value = {
            stage: ev.stage,
            message: ev.message,
            chars: ev.chars ?? progress.value?.chars ?? 0,
            elapsedMs: Date.now() - startedAt,
            logs: nextLogs,
          }
        },
      })

      lastUsage.value = data.usage ?? null
      const content: string = data.choices?.[0]?.message?.content || ""

      if (!content) {
        toast.error("No response from the AI service")
        return false
      }

      if (content.startsWith("ERROR:")) {
        toast.error("Unable to process", { description: content.replace("ERROR:", "").trim() })
        return false
      }

      // Brain Dump and similar modes return Markdown, not JSON.
      if (isPlainTextMode) {
        outputText.value = content
        options?.onSuccess?.(inputText, content, mode)
        toast.success("Content organized!")
        return true
      }

      try {
        let jsonString = content.trim()
        const fenced = jsonString.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/)
        if (fenced) {
          jsonString = fenced[1]
        } else {
          const bare = jsonString.match(/\{[\s\S]*\}/)
          if (bare) jsonString = bare[0]
        }

        const parsed = JSON.parse(jsonString.trim())

        if (isReductionMode) {
          const result = parsed as ShortenResult
          if (result.error) {
            toast.error("Unable to process", { description: result.error })
            return false
          }
          shortenResult.value = result
          if (result.shortenedText) {
            outputText.value = result.shortenedText
            options?.onSuccess?.(inputText, result.shortenedText, mode)
          }
          if (result.warning) {
            toast.warning("Target may be challenging", { description: result.warning })
          }
          toast.success("Text analyzed and shortened!")
        } else {
          const result = parsed as DocumentResult
          if (result.error) {
            toast.error("Unable to process", { description: result.error })
            return false
          }
          diffResult.value = result
          outputText.value = result.processedText
          options?.onSuccess?.(inputText, result.processedText, mode)
          toast.success("Text processed with diff tracking!")
        }
      } catch {
        // Model ignored the JSON contract; treat the whole body as the output.
        outputText.value = content
        options?.onSuccess?.(inputText, content, mode)
        toast.success("Text processed!")
      }

      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        toast.info("Processing cancelled")
        return false
      }
      toast.error("Connection Error", {
        description: error instanceof Error ? error.message : "Failed to connect",
      })
      return false
    } finally {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
      abortController = null
      progress.value = null
      isLoading.value = false
    }
  }

  return { isLoading, outputText, diffResult, shortenResult, lastUsage, progress, process, reset, cancel }
}
