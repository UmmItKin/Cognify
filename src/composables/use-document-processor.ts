import { ref } from "vue"
import { toast } from "vue-sonner"
import { callLLM, getActiveConfig, hasValidApiKey } from "@/lib/api/config"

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

  function reset() {
    diffResult.value = null
    shortenResult.value = null
    outputText.value = ""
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

    try {
      const response = await callLLM(systemPrompt, inputText, { temperature: 0.7 })

      if (!response.ok) {
        // The React version put the raw provider JSON in the toast; keep the
        // detail in the console and show the user something readable.
        console.error("Document request failed", response.status, await response.text())
        toast.error("Could not reach the AI service", {
          description: "Please try again in a moment.",
          duration: 10000,
        })
        return false
      }

      const data = await response.json()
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
      toast.error("Connection Error", {
        description: error instanceof Error ? error.message : "Failed to connect",
      })
      return false
    } finally {
      isLoading.value = false
    }
  }

  return { isLoading, outputText, diffResult, shortenResult, process, reset }
}
