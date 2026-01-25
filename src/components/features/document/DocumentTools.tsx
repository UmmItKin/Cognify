import { useState } from "react"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { MarkdownRenderer } from "@/components/ui/markdown-renderer"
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
import {
  useDocumentProcessor,
  saveToHistory,
  type DocumentResult,
  type ShortenResult,
} from "@/hooks/use-document-processor"
import { AuthProvider } from "@/hooks/use-auth"

// Prompts
import normalPrompt from "@/prompts/documents/normal.md?raw"
import chitChatPrompt from "@/prompts/documents/chit-chat.md?raw"
import academicPrompt from "@/prompts/documents/academic.md?raw"
import shortenPrompt from "@/prompts/documents/shorten.md?raw"
import reductionPrompt from "@/prompts/documents/reduction.md?raw"
import enhancedHumanPrompt from "@/prompts/documents/enhanced.md?raw"
import grammarFixPrompt from "@/prompts/documents/grammar-fix.md?raw"
import documentWithDiffPrompt from "@/prompts/documents/with-diff.md?raw"
import organizePrompt from "@/prompts/documents/organize.md?raw"
import braindumpPrompt from "@/prompts/documents/braindump.md?raw"

const MODES = [
  { id: "Normal", label: "Normal", description: "Standard text processing" },
  { id: "Enhanced Human", label: "Enhanced Human", description: "More natural, conversational" },
  { id: "Grammar Fix", label: "Grammar Fix", description: "Fix grammar only" },
  { id: "Chit-chat", label: "Chit-chat", description: "Casual, friendly tone" },
  { id: "Academic", label: "Academic", description: "Formal academic style" },
  { id: "Shorten", label: "Shorten", description: "Condense text" },
  { id: "Reduction", label: "Reduction", description: "Reduce to specific word count" },
  { id: "Organize", label: "Organize", description: "Restructure messy text" },
  { id: "Brain Dump", label: "Brain Dump", description: "Turn scattered thoughts into structured content" },
] as const

type ModeId = (typeof MODES)[number]["id"]

const PROMPTS: Record<string, string> = {
  Normal: normalPrompt,
  "Enhanced Human": enhancedHumanPrompt,
  "Grammar Fix": grammarFixPrompt,
  "Chit-chat": chitChatPrompt,
  Academic: academicPrompt,
  Shorten: shortenPrompt,
  Reduction: reductionPrompt,
  Organize: organizePrompt,
  "Brain Dump": braindumpPrompt,
}

const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0)

// Sub-components for cleaner code
function DiffView({ result }: { result: DocumentResult }) {
  const openTranslate = () => {
    const url = `https://translate.google.com/?sl=auto&tl=zh-TW&text=${encodeURIComponent(result.processedText)}&op=translate`
    window.open(url, "_blank")
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-lg font-semibold">Transformed Text</h3>
          <Tooltip>
            <TooltipTrigger asChild>
              <button onClick={openTranslate} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground">
                <Languages className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Open in Google Translate</TooltipContent>
          </Tooltip>
        </div>
        <span className="text-sm text-muted-foreground">
          Changes: <span className="font-medium text-primary">{result.changesCount || result.transformations?.length || 0}</span>
        </span>
      </div>

      <div className="p-4 rounded-lg border bg-card">
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{result.processedText}</p>
      </div>

      {result.transformations?.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium text-muted-foreground">Transformations</h4>
          <div className="flex flex-wrap gap-2">
            {result.transformations.map((t, i) => (
              <Tooltip key={i}>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border bg-muted/50 text-xs cursor-help hover:bg-muted">
                    <span className="text-muted-foreground">{t.original}</span>
                    <span>→</span>
                    <span className="font-medium">{t.replacement}</span>
                  </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">{t.reason}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>
      )}

      {result.diffSegments?.length > 0 && (
        <div className="p-4 rounded-lg border bg-muted/50">
          <p className="text-sm leading-relaxed whitespace-pre-wrap">
            {result.diffSegments.map((seg, i) => {
              if (seg.type === "unchanged") return <span key={i}>{seg.text}</span>
              if (seg.type === "removed") {
                return (
                  <span key={i} className="text-muted-foreground line-through px-0.5">
                    {seg.text}
                  </span>
                )
              }
              return (
                <Tooltip key={i}>
                  <TooltipTrigger asChild>
                    <span className="text-blue-400 font-medium px-0.5 cursor-help">{seg.text}</span>
                  </TooltipTrigger>
                  <TooltipContent>{seg.reason || "Replacement"}</TooltipContent>
                </Tooltip>
              )
            })}
          </p>
        </div>
      )}
    </div>
  )
}

function ShortenView({ result }: { result: ShortenResult }) {
  const { analysis, warning, shortenedText, actualWords, preservedElements, removedElements, suggestions } = result

  const feasibilityStyles: Record<string, string> = {
    easy: "bg-primary/10 text-primary border-primary/20",
    moderate: "bg-accent text-accent-foreground border-border",
    difficult: "bg-orange-500/10 text-orange-500 border-orange-500/20",
    impossible: "bg-destructive/10 text-destructive border-destructive/20",
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Reduction Analysis</h3>
        <span className={`px-2 py-1 rounded-md text-xs font-medium ring-1 ring-inset ${feasibilityStyles[analysis.feasibility]}`}>
          {analysis.feasibility.charAt(0).toUpperCase() + analysis.feasibility.slice(1)}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Current", value: analysis.currentWords },
          { label: "Target", value: analysis.targetWords },
          { label: "Achieved", value: actualWords, highlight: true },
        ].map((stat) => (
          <div key={stat.label} className="rounded-md border bg-card p-3 text-center">
            <p className={`text-2xl font-semibold ${stat.highlight ? "text-primary" : ""}`}>{stat.value}</p>
            <p className="text-xs text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Reduction</span>
          <span className="font-medium">{analysis.reductionPercent.toFixed(1)}%</span>
        </div>
        <div className="h-2 rounded-full bg-secondary overflow-hidden">
          <div className="h-full bg-primary transition-all" style={{ width: `${Math.min(analysis.reductionPercent, 100)}%` }} />
        </div>
      </div>

      <p className="text-sm text-muted-foreground p-3 rounded-md border bg-muted/50">{analysis.explanation}</p>

      {warning && (
        <div className="flex gap-3 p-3 rounded-md border border-destructive/50 bg-destructive/10">
          <Icon icon="lucide:triangle-alert" className="size-4 text-destructive shrink-0 mt-0.5" />
          <p className="text-sm text-destructive">{warning}</p>
        </div>
      )}

      {shortenedText && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium">Shortened Text</h4>
          <div className="p-4 rounded-md border bg-card">
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{shortenedText}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {preservedElements?.length > 0 && (
          <div className="p-3 rounded-md border bg-card">
            <div className="flex items-center gap-1.5 mb-2">
              <Icon icon="lucide:check" className="size-3.5 text-primary" />
              <h4 className="text-sm font-medium">Preserved</h4>
            </div>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {preservedElements.map((el, i) => (
                <li key={i}>• {el}</li>
              ))}
            </ul>
          </div>
        )}
        {removedElements?.length > 0 && (
          <div className="p-3 rounded-md border bg-card">
            <div className="flex items-center gap-1.5 mb-2">
              <Icon icon="lucide:x" className="size-3.5 text-muted-foreground" />
              <h4 className="text-sm font-medium">Removed</h4>
            </div>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {removedElements.map((el, i) => (
                <li key={i}>• {el}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {suggestions && (
        <div className="flex gap-3 p-3 rounded-md border bg-muted/50">
          <Icon icon="lucide:lightbulb" className="size-4 text-primary shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground">{suggestions}</p>
        </div>
      )}
    </div>
  )
}

function DocumentToolsContent() {
  const [selectedMode, setSelectedMode] = useState<ModeId>("Normal")
  const [inputText, setInputText] = useState("")
  const [targetWords, setTargetWords] = useState("")
  const [showDialog, setShowDialog] = useState(false)

  const { isLoading, outputText, diffResult, shortenResult, process, setOutputText } = useDocumentProcessor({
    onSuccess: saveToHistory,
  })

  const inputWordCount = countWords(inputText)
  const outputWordCount = countWords(outputText)
  const suggestedTarget = Math.round(inputWordCount * 0.7)

  const handleProcess = async () => {
    if (selectedMode === "Reduction") {
      const target = parseInt(targetWords)
      if (!targetWords || isNaN(target) || target <= 0) {
        toast.warning("Please enter a valid target word count")
        return
      }
      if (target >= inputWordCount) {
        toast.warning("Target must be less than current word count")
        return
      }
      const content = `CURRENT_WORDS: ${inputWordCount}\nTARGET_WORDS: ${target}\nTEXT:\n${inputText}`
      await process(content, reductionPrompt, selectedMode, true)
    } else if (selectedMode === "Brain Dump") {
      // Brain Dump uses its own prompt directly (supports Chinese/Cantonese, outputs Markdown not JSON)
      await process(inputText, braindumpPrompt, selectedMode, false, true)
    } else {
      await process(inputText, documentWithDiffPrompt.replace("{{MODE}}", PROMPTS[selectedMode]), selectedMode)
    }
  }

  const handleButtonClick = () => {
    if (outputText.trim()) {
      setShowDialog(true)
    } else {
      handleProcess()
    }
  }

  return (
    <>
      <div className="flex flex-col gap-4 h-full">
        {/* Mode Selection */}
        <div className="flex items-center gap-3 flex-wrap">
          <Select value={selectedMode} onValueChange={(v) => setSelectedMode(v as ModeId)}>
            <SelectTrigger className="w-auto gap-2 border bg-primary/10 hover:bg-primary/20 text-primary h-9 px-3 rounded-full">
              <Pen className="size-3.5" />
              <span>{MODES.find((m) => m.id === selectedMode)?.label}</span>
            </SelectTrigger>
            <SelectContent>
              {MODES.map((mode) => (
                <SelectItem key={mode.id} value={mode.id}>
                  <div className="flex flex-col">
                    <span>{mode.label}</span>
                    <span className="text-xs text-muted-foreground">{mode.description}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedMode === "Reduction" && (
            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground">Target:</label>
              <input
                type="text"
                inputMode="numeric"
                value={targetWords}
                onChange={(e) => /^\d*$/.test(e.target.value) && setTargetWords(e.target.value)}
                placeholder={suggestedTarget > 0 ? `~${suggestedTarget}` : "words"}
                className="w-24 h-9 px-3 rounded-full border bg-background text-sm text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-sm text-muted-foreground">words</span>
            </div>
          )}
        </div>

        {/* Editor Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0">
          <div className="flex flex-col gap-2 min-h-[200px]">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Paste your text here..."
              className="flex-1 w-full min-h-[180px] rounded-lg border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
            />
            <span className="text-sm text-muted-foreground">{inputWordCount} words</span>
          </div>

          <div className="flex flex-col gap-2 min-h-[300px]">
            <div className="relative flex-1 min-h-[280px] overflow-auto">
              {shortenResult ? (
                <div className="h-full rounded-lg border bg-muted p-4 overflow-auto">
                  <ShortenView result={shortenResult} />
                </div>
              ) : diffResult ? (
                <div className="h-full rounded-lg border bg-muted p-4 overflow-auto">
                  <DiffView result={diffResult} />
                </div>
              ) : outputText ? (
                <div className="h-full rounded-lg border bg-muted px-4 py-3 overflow-auto">
                  {selectedMode === "Brain Dump" ? (
                    <MarkdownRenderer content={outputText} />
                  ) : (
                    <p className="text-sm whitespace-pre-wrap">{outputText}</p>
                  )}
                </div>
              ) : (
                <div className="h-full rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground">
                  Processed text will appear here
                </div>
              )}
              {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-muted/80 rounded-lg">
                  <Spinner className="size-16 text-primary" />
                </div>
              )}
            </div>
            <span className="text-sm text-muted-foreground">{outputWordCount} words</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-center gap-3">
          <Button size="lg" onClick={handleButtonClick} disabled={isLoading}>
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
                toast.success("Copied!")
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
            <DialogDescription>This will replace the current output. Continue?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setShowDialog(false)
                handleProcess()
              }}
            >
              Replace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function DocumentTools() {
  return (
    <AuthProvider>
      <DocumentToolsContent />
    </AuthProvider>
  )
}
