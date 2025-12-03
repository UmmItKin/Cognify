import { useState } from "react"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Languages, Pen } from "lucide-react"
import { Icon } from "@iconify/react"
import normalPrompt from "@/prompts/humanizer/normal.md?raw"
import chitChatPrompt from "@/prompts/humanizer/chit-chat.md?raw"
import academicPrompt from "@/prompts/humanizer/academic.md?raw"
import shortenPrompt from "@/prompts/humanizer/shorten.md?raw"
import shortenTargetPrompt from "@/prompts/humanizer/shorten-target.md?raw"
import enhancedHumanPrompt from "@/prompts/humanizer/enhanced.md?raw"
import grammarFixPrompt from "@/prompts/humanizer/grammar-fix.md?raw"
import humanizeWithDiffPrompt from "@/prompts/humanizer/with-diff.md?raw"
import organizePrompt from "@/prompts/humanizer/organize.md?raw"

const modes = [
  { id: "Normal", label: "Normal", description: "Standard humanization" },
  { id: "Enhanced Human", label: "Enhanced Human", description: "More natural, conversational" },
  { id: "Grammar Fix", label: "Grammar Fix", description: "Fix grammar only" },
  { id: "Chit-chat", label: "Chit-chat", description: "Casual, friendly tone" },
  { id: "Academic", label: "Academic", description: "Formal academic style" },
  { id: "Shorten", label: "Shorten", description: "Condense text" },
  { id: "Shorten to Target", label: "Shorten to Target", description: "Reduce to specific word count" },
  { id: "Organize", label: "Organize", description: "Restructure messy text" },
] as const

type ModeId = typeof modes[number]["id"]

const PROMPTS = {
  "Normal": normalPrompt,
  "Enhanced Human": enhancedHumanPrompt,
  "Grammar Fix": grammarFixPrompt,
  "Chit-chat": chitChatPrompt,
  "Academic": academicPrompt,
  "Shorten": shortenPrompt,
  "Shorten to Target": shortenTargetPrompt,
  "Organize": organizePrompt,
}

interface Transformation {
  original: string
  replacement: string
  reason: string
}

interface DiffSegment {
  type: "unchanged" | "removed" | "added"
  text: string
  reason?: string
}

interface HumanizeResult {
  humanizedText: string
  changesCount?: number
  transformations: Transformation[]
  diffSegments: DiffSegment[]
  error?: string
}

interface ShortenTargetAnalysis {
  currentWords: number
  targetWords: number
  reductionPercent: number
  feasibility: "easy" | "moderate" | "difficult" | "impossible"
  explanation: string
}

interface ShortenTargetResult {
  analysis: ShortenTargetAnalysis
  warning: string | null
  shortenedText: string | null
  actualWords: number
  preservedElements: string[]
  removedElements: string[]
  suggestions: string | null
  error?: string
}

export function DocumentTools() {
  const [selectedMode, setSelectedMode] = useState<ModeId>("Normal")
  const [inputText, setInputText] = useState("")
  const [outputText, setOutputText] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [showDialog, setShowDialog] = useState(false)
  const [diffResult, setDiffResult] = useState<HumanizeResult | null>(null)
  const [targetWordCount, setTargetWordCount] = useState<string>("")
  const [shortenTargetResult, setShortenTargetResult] = useState<ShortenTargetResult | null>(null)

  const inputWordCount = inputText.trim() ? inputText.trim().split(/\s+/).length : 0
  const outputWordCount = outputText.trim() ? outputText.trim().split(/\s+/).length : 0

  // Auto-suggest target word count when switching to Shorten to Target mode
  const suggestedTarget = Math.round(inputWordCount * 0.7) // Suggest 70% of original

  const handleHumanize = async () => {
    if (!inputText.trim()) {
      toast.warning("Please enter some text to process")
      return
    }

    if (selectedMode === "Shorten to Target") {
      const target = parseInt(targetWordCount)
      if (!targetWordCount || isNaN(target) || target <= 0) {
        toast.warning("Please enter a valid target word count")
        return
      }
      if (target >= inputWordCount) {
        toast.warning("Target word count must be less than the current word count")
        return
      }
    }

    // Determine which API to use based on priority
    const apiPriority = (localStorage.getItem("api-priority") || "grok") as "grok" | "openai" | "deepseek"
    
    let apiKey: string | null
    let model: string
    let baseURL: string
    let apiName: string
    
    if (apiPriority === "deepseek") {
      apiKey = localStorage.getItem("deepseek-api-key")
      model = localStorage.getItem("deepseek-model") || "deepseek-chat"
      apiName = "DeepSeek"
      baseURL = "https://api.deepseek.com/chat/completions"
      
      if (!apiKey) {
        toast.error("Please set your DeepSeek API key in Settings first")
        return
      }
    } else if (apiPriority === "openai") {
      apiKey = localStorage.getItem("openai-api-key")
      model = localStorage.getItem("openai-model") || "gpt-4o-mini"
      apiName = "OpenAI"
      const useCustomURL = localStorage.getItem("use-custom-url") === "true"
      const customBaseURL = localStorage.getItem("openai-base-url")
      
      if (useCustomURL && customBaseURL) {
        baseURL = customBaseURL
      } else {
        baseURL = "https://api.openai.com/v1/chat/completions"
      }
      
      if (!apiKey) {
        toast.error("Please set your OpenAI API key in Settings first")
        return
      }
    } else {
      apiKey = localStorage.getItem("grok-api-key")
      model = localStorage.getItem("grok-model") || "grok-3-mini"
      apiName = "Grok AI"
      baseURL = "https://api.x.ai/v1/chat/completions"
      
      if (!apiKey) {
        toast.error("Please set your Grok API key in Settings first")
        return
      }
    }

    setIsLoading(true)
    setOutputText("")
    setDiffResult(null)
    setShortenTargetResult(null)

    try {
      // Use appropriate prompt based on mode
      const promptToUse = selectedMode === "Shorten to Target" 
        ? shortenTargetPrompt 
        : humanizeWithDiffPrompt
      
      // Format input for Shorten to Target mode
      const userContent = selectedMode === "Shorten to Target"
        ? `CURRENT_WORDS: ${inputWordCount}\nTARGET_WORDS: ${parseInt(targetWordCount)}\nTEXT:\n${inputText}`
        : inputText

      const response = await fetch(baseURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          messages: [
            {
              role: "system",
              content: promptToUse,
            },
            {
              role: "user",
              content: userContent,
            },
          ],
          model: model,
          stream: false,
          temperature: 0.7,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        toast.error("API Error", {
          description: JSON.stringify(errorData, null, 2),
          duration: 15000,
        })
        return
      }

      const data = await response.json()
      const responseContent = data.choices?.[0]?.message?.content || ""
      
      if (!responseContent) {
        toast.error("No response from API")
        return
      }

      // Parse JSON response for diff view
      try {
          let jsonString = responseContent.trim()
          const jsonMatch = jsonString.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/)
          if (jsonMatch) {
            jsonString = jsonMatch[1]
          } else {
            const rawJsonMatch = jsonString.match(/\{[\s\S]*\}/)
            if (rawJsonMatch) {
              jsonString = rawJsonMatch[0]
            }
          }
          
          const parsed = JSON.parse(jsonString.trim())
          
          // Handle Shorten to Target mode response
          if (selectedMode === "Shorten to Target") {
            const shortenResult = parsed as ShortenTargetResult
            
            if (shortenResult.error) {
              toast.error("Unable to process", {
                description: shortenResult.error,
                duration: 8000,
              })
              return
            }
            
            setShortenTargetResult(shortenResult)
            if (shortenResult.shortenedText) {
              setOutputText(shortenResult.shortenedText)
              saveToHistory(inputText, shortenResult.shortenedText, selectedMode)
            }
            
            // Show warning toast if there's a warning
            if (shortenResult.warning) {
              toast.warning("Target may be challenging", {
                description: shortenResult.warning,
                duration: 10000,
              })
            }
            
            toast.success("Text analyzed and shortened!")
          } else {
            // Handle regular diff mode response
            const diffParsed = parsed as HumanizeResult
            
            if (diffParsed.error) {
              toast.error("Unable to process", {
                description: diffParsed.error,
                duration: 8000,
              })
              return
            }
            
            setDiffResult(diffParsed)
            setOutputText(diffParsed.humanizedText)
            saveToHistory(inputText, diffParsed.humanizedText, selectedMode)
            toast.success("Text processed with diff tracking!")
          }
        } catch (parseError) {
          // Fallback: treat response as plain text
          setOutputText(responseContent)
          saveToHistory(inputText, responseContent, selectedMode)
          toast.success("Text processed! (Diff parsing failed)")
        }
    } catch (error) {
      toast.error("Connection Error", {
        description: error instanceof Error ? error.message : "Failed to connect to API",
        duration: 10000,
      })
    } finally {
      setIsLoading(false)
    }
  }

  const saveToHistory = (input: string, output: string, mode: string) => {
    const historyItem = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      mode,
      input,
      output,
    }

    const savedHistory = localStorage.getItem("document-history")
    const history = savedHistory ? JSON.parse(savedHistory) : []
    history.unshift(historyItem)
    
    if (history.length > 100) {
      history.pop()
    }
    
    localStorage.setItem("document-history", JSON.stringify(history))
  }

  const handleButtonClick = () => {
    if (outputText.trim()) {
      setShowDialog(true)
    } else {
      handleHumanize()
    }
  }

  // Render diff view with highlighted changes
  const renderDiffView = () => {
    if (!diffResult) return null

    const openInGoogleTranslate = () => {
      const text = encodeURIComponent(diffResult.humanizedText)
      // auto detect source language, translate to Chinese Traditional
      const url = `https://translate.google.com/?sl=auto&tl=zh-TW&text=${text}&op=translate`
      window.open(url, "_blank")
    }

    return (
      <div className="space-y-4">
        {/* Changes Count */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold">Transformed Text</h3>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={openInGoogleTranslate}
                  className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                  aria-label="Open in Google Translate"
                >
                  <Languages className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p className="text-xs">Open in Google Translate</p>
              </TooltipContent>
            </Tooltip>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Changes Made:</span>
            <span className="text-sm font-medium text-primary">{diffResult.changesCount || diffResult.transformations?.length || 0}</span>
          </div>
        </div>

        {/* Humanized Text */}
        <div className="p-4 rounded-lg border border-border bg-card">
          <p className="text-sm leading-relaxed">{diffResult.humanizedText}</p>
        </div>

        {/* Transformations Applied */}
        {diffResult.transformations && diffResult.transformations.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">Transformations Applied</h4>
            <div className="flex flex-wrap gap-2">
              {diffResult.transformations.map((t, i) => (
                <Tooltip key={i}>
                  <TooltipTrigger asChild>
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-border bg-muted/50 text-xs cursor-help hover:bg-muted transition-colors">
                      <span className="text-muted-foreground">{t.original}</span>
                      <span className="text-muted-foreground">→</span>
                      <span className="font-medium">{t.replacement}</span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs">
                    <p className="text-xs">{t.reason}</p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>
        )}

        {/* Inline Diff View */}
        {diffResult.diffSegments && diffResult.diffSegments.length > 0 && (
          <div className="p-4 rounded-lg border border-border bg-muted/50">
            <p className="text-sm leading-relaxed">
              {diffResult.diffSegments.map((segment, i) => {
                if (segment.type === "unchanged") {
                  return <span key={i}>{segment.text}</span>
                } else if (segment.type === "removed") {
                  return (
                    <Tooltip key={i}>
                      <TooltipTrigger asChild>
                        <span className="text-muted-foreground line-through cursor-help px-0.5">
                          {segment.text}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs">
                        <p className="text-xs">Original text (removed)</p>
                      </TooltipContent>
                    </Tooltip>
                  )
                } else {
                  return (
                    <Tooltip key={i}>
                      <TooltipTrigger asChild>
                        <span className="text-blue-400 cursor-help px-0.5 font-medium">
                          {segment.text}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs">
                        <p className="text-xs">{segment.reason || "Replacement text"}</p>
                      </TooltipContent>
                    </Tooltip>
                  )
                }
              })}
            </p>
          </div>
        )}
      </div>
    )
  }

  const renderShortenTargetView = () => {
    if (!shortenTargetResult) return null

    const { analysis, warning, shortenedText, actualWords, preservedElements, removedElements, suggestions } = shortenTargetResult

    const openInGoogleTranslate = () => {
      if (!shortenedText) return
      const text = encodeURIComponent(shortenedText)
      const url = `https://translate.google.com/?sl=auto&tl=zh-TW&text=${text}&op=translate`
      window.open(url, "_blank")
    }

    const feasibilityVariants = {
      easy: "bg-primary/10 text-primary border-primary/20",
      moderate: "bg-accent text-accent-foreground border-border",
      difficult: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20",
      impossible: "bg-destructive/10 text-destructive border-destructive/20",
    }

    const feasibilityLabels = {
      easy: "Easy",
      moderate: "Moderate",
      difficult: "Difficult",
      impossible: "Impossible",
    }

    return (
      <div className="space-y-4">
        {/* Analysis Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium">AI Analysis</h3>
            {shortenedText && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={openInGoogleTranslate}
                    className="p-1.5 rounded-md hover:bg-accent transition-colors text-muted-foreground hover:text-foreground"
                    aria-label="Open in Google Translate"
                  >
                    <Languages className="size-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p className="text-xs">Open in Google Translate</p>
                </TooltipContent>
              </Tooltip>
            )}
          </div>
          <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${feasibilityVariants[analysis.feasibility]}`}>
            {feasibilityLabels[analysis.feasibility]}
          </span>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-md border bg-card p-3 text-center shadow-sm">
            <p className="text-2xl font-semibold tracking-tight">{analysis.currentWords}</p>
            <p className="text-xs text-muted-foreground">Current</p>
          </div>
          <div className="rounded-md border bg-card p-3 text-center shadow-sm">
            <p className="text-2xl font-semibold tracking-tight">{analysis.targetWords}</p>
            <p className="text-xs text-muted-foreground">Target</p>
          </div>
          <div className="rounded-md border bg-card p-3 text-center shadow-sm">
            <p className="text-2xl font-semibold tracking-tight text-primary">{actualWords}</p>
            <p className="text-xs text-muted-foreground">Achieved</p>
          </div>
        </div>

        {/* Reduction Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Reduction</span>
            <span className="font-medium tabular-nums">{analysis.reductionPercent.toFixed(1)}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div 
              className="h-full bg-primary transition-all duration-500"
              style={{ width: `${Math.min(analysis.reductionPercent, 100)}%` }}
            />
          </div>
        </div>

        {/* Explanation */}
        <div className="rounded-md border bg-muted/50 p-3">
          <p className="text-sm text-muted-foreground leading-relaxed">{analysis.explanation}</p>
        </div>

        {/* Warning Alert */}
        {warning && (
          <div className="flex gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-3">
            <Icon icon="lucide:triangle-alert" className="size-4 text-destructive mt-0.5 shrink-0" />
            <p className="text-sm text-destructive">{warning}</p>
          </div>
        )}

        {/* Shortened Text */}
        {shortenedText && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Shortened Text</h4>
            <div className="rounded-md border bg-card p-4 shadow-sm">
              <p className="text-sm leading-relaxed">{shortenedText}</p>
            </div>
          </div>
        )}

        {/* Preserved & Removed Elements */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {preservedElements && preservedElements.length > 0 && (
            <div className="rounded-md border bg-card p-3 shadow-sm">
              <div className="mb-2 flex items-center gap-1.5">
                <Icon icon="lucide:check" className="size-3.5 text-primary" />
                <h4 className="text-sm font-medium">Preserved</h4>
              </div>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {preservedElements.map((el, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-muted-foreground/50">•</span>
                    <span>{el}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {removedElements && removedElements.length > 0 && (
            <div className="rounded-md border bg-card p-3 shadow-sm">
              <div className="mb-2 flex items-center gap-1.5">
                <Icon icon="lucide:x" className="size-3.5 text-muted-foreground" />
                <h4 className="text-sm font-medium">Removed</h4>
              </div>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {removedElements.map((el, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-muted-foreground/50">•</span>
                    <span>{el}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Suggestions */}
        {suggestions && (
          <div className="flex gap-3 rounded-md border bg-muted/50 p-3">
            <Icon icon="lucide:lightbulb" className="size-4 text-primary mt-0.5 shrink-0" />
            <div>
              <h4 className="text-sm font-medium mb-0.5">Suggestions</h4>
              <p className="text-xs text-muted-foreground">{suggestions}</p>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="flex flex-col gap-4 h-full">
        {/* Mode Selection - Claude.ai style dropdown at top */}
        <div className="flex items-center gap-3 flex-wrap">
          <Select value={selectedMode} onValueChange={(value) => setSelectedMode(value as ModeId)}>
            <SelectTrigger className="w-auto gap-2 border border-input bg-primary/10 hover:bg-primary/20 text-primary h-9 px-3 rounded-full">
              <Pen className="size-3.5" />
              <span>{modes.find(m => m.id === selectedMode)?.label}</span>
            </SelectTrigger>
            <SelectContent align="start">
              {modes.map((mode) => (
                <SelectItem 
                  key={mode.id} 
                  value={mode.id} 
                  className="cursor-pointer data-[state=checked]:bg-primary/10 data-[state=checked]:text-primary"
                >
                  <div className="flex flex-col">
                    <span>{mode.label}</span>
                    <span className="text-xs text-muted-foreground">{mode.description}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedMode === "Shorten to Target" && (
            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground whitespace-nowrap">Target:</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={targetWordCount}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === "" || /^\d+$/.test(val)) {
                    setTargetWordCount(val)
                  }
                }}
                placeholder={suggestedTarget > 0 ? `~${suggestedTarget}` : "words"}
                className="w-24 h-9 px-3 rounded-full border border-input bg-background text-sm text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-sm text-muted-foreground">words</span>
              {inputWordCount > 0 && targetWordCount && (
                <span className="text-xs text-muted-foreground">
                  ({Math.round((1 - parseInt(targetWordCount) / inputWordCount) * 100)}% reduction)
                </span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0">
          {/* Input Area */}
          <div className="flex flex-col gap-2 min-h-0">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Paste your text here..."
              className="flex-1 w-full rounded-lg border border-input bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
            />
            <div className="text-sm text-muted-foreground">
              {inputWordCount} words
            </div>
          </div>

          {/* Output Area */}
          <div className="flex flex-col gap-2 min-h-0">
            <div className="relative flex-1 min-h-0 overflow-auto">
              {shortenTargetResult ? (
                <div className="h-full rounded-lg border border-input bg-muted p-4 overflow-auto">
                  {renderShortenTargetView()}
                </div>
              ) : diffResult ? (
                <div className="h-full rounded-lg border border-input bg-muted p-4 overflow-auto">
                  {renderDiffView()}
                </div>
              ) : (
                <div className="flex-1 w-full h-full rounded-lg border border-input bg-muted px-4 py-3 text-sm text-muted-foreground">
                  Processed text will appear here
                </div>
              )}
              {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-muted/80 rounded-lg">
                  <Spinner className="size-16 text-primary" />
                </div>
              )}
            </div>
            <div className="text-sm text-muted-foreground">
              {outputWordCount} words
            </div>
          </div>
        </div>

        <div className="flex justify-center gap-3">
          <Button
            size="lg"
            onClick={handleButtonClick}
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Spinner className="mr-2" />
                Processing...
              </>
            ) : (
              "Process Text"
            )}
          </Button>
          {outputText && (
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(outputText)
                toast.success("Copied to clipboard!")
              }}
            >
              Copy
            </Button>
          )}
        </div>
      </div>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace existing text?</DialogTitle>
            <DialogDescription>
              Are you sure you want to replace the current output text? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setShowDialog(false)
                handleHumanize()
              }}
            >
              Yes, Replace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}