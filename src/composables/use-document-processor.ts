import { ref } from "vue"
import { toast } from "vue-sonner"
import { callLLMStream, getActiveConfig, hasAuthToken, type TokenUsage } from "@/lib/api/config"
import { useTopLoader } from "@/composables/use-top-loader"

export type ResponseFormat = "diff" | "shorten" | "markdown"

const STAGE_PROGRESS: Record<string, number> = {
  starting: 20,
  session: 45,
  thinking: 70,
  generating: 90,
}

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

export function useDocumentProcessor(options?: Options) {
  const isLoading = ref(false)
  const topLoader = useTopLoader()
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
    processOptions?: {
      responseFormat?: ResponseFormat
      rawInputText?: string
    }
  ): Promise<boolean> {
    const responseFormat = processOptions?.responseFormat ?? "diff"
    if (!inputText.trim()) {
      toast.warning("Please enter some text to process")
      return false
    }

    if (!hasAuthToken()) {
      const { providerName } = getActiveConfig()
      toast.error(`Please login to use ${providerName}`)
      return false
    }

    isLoading.value = true
    topLoader.start()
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
        mode,
        inputText: processOptions?.rawInputText ?? inputText,
        temperature: 0.7,
        signal: abortController.signal,
        onProgress: (ev) => {
          if (STAGE_PROGRESS[ev.stage]) {
            topLoader.set(STAGE_PROGRESS[ev.stage])
          }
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

      if (responseFormat === "markdown") {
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

        if (responseFormat === "shorten") {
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
      topLoader.done()
    }
  }

  return { isLoading, outputText, diffResult, shortenResult, lastUsage, progress, process, reset, cancel }
}
