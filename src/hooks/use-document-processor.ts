import { useState } from "react"
import { toast } from "sonner"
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

interface UseDocumentProcessorOptions {
  onSuccess?: (input: string, output: string, mode: string) => void
}

export function useDocumentProcessor(options?: UseDocumentProcessorOptions) {
  const [isLoading, setIsLoading] = useState(false)
  const [diffResult, setDiffResult] = useState<DocumentResult | null>(null)
  const [shortenResult, setShortenResult] = useState<ShortenResult | null>(null)
  const [outputText, setOutputText] = useState("")

  const reset = () => {
    setDiffResult(null)
    setShortenResult(null)
    setOutputText("")
  }

  const process = async (
    inputText: string,
    systemPrompt: string,
    mode: string,
    isReductionMode = false,
    isPlainTextMode = false
  ) => {
    if (!inputText.trim()) {
      toast.warning("Please enter some text to process")
      return false
    }

    if (!hasValidApiKey()) {
      const { providerName } = getActiveConfig()
      toast.error(`Please set your ${providerName} API key in Settings first`)
      return false
    }

    setIsLoading(true)
    reset()

    try {
      const response = await callLLM(systemPrompt, inputText, { temperature: 0.7 })

      if (!response.ok) {
        const errorData = await response.json()
        toast.error("API Error", {
          description: errorData.error?.message || JSON.stringify(errorData),
          duration: 10000,
        })
        return false
      }

      const data = await response.json()
      const content = data.choices?.[0]?.message?.content || ""

      if (!content) {
        toast.error("No response from API")
        return false
      }

      // Check for error prefix
      if (content.startsWith("ERROR:")) {
        toast.error("Unable to process", { description: content.replace("ERROR:", "").trim() })
        return false
      }

      // Plain text mode - no JSON parsing needed (e.g., Brain Dump mode)
      if (isPlainTextMode) {
        setOutputText(content)
        options?.onSuccess?.(inputText, content, mode)
        toast.success("Content organized!")
        return true
      }

      // Parse JSON response
      try {
        let jsonString = content.trim()
        const jsonMatch = jsonString.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/)
        if (jsonMatch) {
          jsonString = jsonMatch[1]
        } else {
          const rawMatch = jsonString.match(/\{[\s\S]*\}/)
          if (rawMatch) jsonString = rawMatch[0]
        }

        const parsed = JSON.parse(jsonString.trim())

        if (isReductionMode) {
          const result = parsed as ShortenResult
          if (result.error) {
            toast.error("Unable to process", { description: result.error })
            return false
          }
          setShortenResult(result)
          if (result.shortenedText) {
            setOutputText(result.shortenedText)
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
          setDiffResult(result)
          setOutputText(result.processedText)
          options?.onSuccess?.(inputText, result.processedText, mode)
          toast.success("Text processed with diff tracking!")
        }
      } catch {
        // Fallback: plain text
        setOutputText(content)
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
      setIsLoading(false)
    }
  }

  return {
    isLoading,
    outputText,
    diffResult,
    shortenResult,
    process,
    reset,
    setOutputText,
  }
}

// History management
const HISTORY_KEY = "document-history"
const MAX_HISTORY = 100

export function saveToHistory(input: string, output: string, mode: string) {
  const item = {
    id: Date.now().toString(),
    timestamp: Date.now(),
    mode,
    input,
    output,
  }

  const saved = localStorage.getItem(HISTORY_KEY)
  const history = saved ? JSON.parse(saved) : []
  history.unshift(item)

  if (history.length > MAX_HISTORY) {
    history.pop()
  }

  localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
}
