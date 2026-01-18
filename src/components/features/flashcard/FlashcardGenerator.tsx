import { useState, useCallback, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { callLLM, getActiveConfig, hasValidApiKey } from "@/lib/api/config"
import flashcardPrompt from "@/prompts/flashcard-generator.md?raw"
import { GoogleGenAI } from "@google/genai"
import { isAuthenticated } from "@/lib/api/auth"
import { getGeminiKey, getGeminiFlashcardModel } from "@/lib/api/settings"
import {
  getFlashcardSets,
  createFlashcardSet,
  deleteFlashcardSet,
  type FlashcardSet as SavedFlashcardSet,
} from "@/lib/api/flashcard"
import { AuthProvider } from "@/hooks/use-auth"

interface Flashcard {
  id: number
  front: string
  back: string
  hint: string | null
  category: string | null
}

interface FlashcardSet {
  title: string
  totalCards: number
  flashcards: Flashcard[]
  error?: string
}

type ViewMode = "input" | "study" | "history"

const DIFFICULTY_LEVELS = [
  { id: "random", label: "Random Mix", description: "Varied difficulty" },
  { id: "easy", label: "Easy", description: "Basic recall" },
  { id: "medium", label: "Medium", description: "Understanding" },
  { id: "hard", label: "Hard", description: "Application" },
  { id: "insane", label: "Insane", description: "Expert level" },
] as const

const CARD_COUNT_OPTIONS = [5, 10, 15, 20, 30, 50] as const

function FlashcardGeneratorContent() {
  const [inputText, setInputText] = useState("")
  const [flashcardSet, setFlashcardSet] = useState<FlashcardSet | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [currentCardIndex, setCurrentCardIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>("input")
  const [slideDirection, setSlideDirection] = useState<"left" | "right" | null>(null)
  const [isAnimating, setIsAnimating] = useState(false)
  const [cardCount, setCardCount] = useState<number>(10)
  const [difficulty, setDifficulty] = useState<string>("random")
  const [pdfFile, setPdfFile] = useState<{ name: string; base64: string } | null>(null)

  // History state
  const [savedSets, setSavedSets] = useState<SavedFlashcardSet[]>([])
  const [isLoadingSets, setIsLoadingSets] = useState(false)
  
  // Delete confirmation dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [setToDelete, setSetToDelete] = useState<string | null>(null)

  // Load saved flashcard sets
  const loadSavedSets = useCallback(async () => {
    if (!isAuthenticated()) return

    setIsLoadingSets(true)
    try {
      const response = await getFlashcardSets(50, 0)
      setSavedSets(response.sets || [])
    } catch (error) {
      console.error("Failed to load saved sets:", error)
    } finally {
      setIsLoadingSets(false)
    }
  }, [])

  // Load saved sets on mount if authenticated
  useEffect(() => {
    if (isAuthenticated()) {
      loadSavedSets()
    }
  }, [loadSavedSets])

  // Navigate to flashcard viewer
  const openFlashcardSet = (setId: string) => {
    window.location.href = `/flashcard/${setId}`
  }

  // Open delete confirmation dialog
  const openDeleteDialog = (setId: string) => {
    setSetToDelete(setId)
    setDeleteDialogOpen(true)
  }

  // Confirm delete a saved flashcard set
  const confirmDeleteSet = async () => {
    if (!setToDelete) return

    try {
      await deleteFlashcardSet(setToDelete)
      setSavedSets((prev) => prev.filter((s) => s.id !== setToDelete))
      toast.success("Flashcard set deleted")
    } catch (error) {
      toast.error("Failed to delete", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setDeleteDialogOpen(false)
      setSetToDelete(null)
    }
  }

  // Save current flashcard set to backend
  const saveCurrentSet = async () => {
    if (!flashcardSet || !isAuthenticated()) {
      toast.error("Please login to save flashcards")
      return
    }

    try {
      const difficultyLabel = DIFFICULTY_LEVELS.find((d) => d.id === difficulty)?.label || "Random Mix"
      
      await createFlashcardSet({
        title: flashcardSet.title,
        source_type: pdfFile ? "pdf" : "text",
        source_name: pdfFile?.name,
        difficulty: difficultyLabel,
        flashcards: flashcardSet.flashcards.map((card) => ({
          front: card.front,
          back: card.back,
          hint: card.hint || undefined,
          category: card.category || undefined,
        })),
      })
      
      toast.success("Flashcards saved!")
      loadSavedSets() // Refresh the list
    } catch (error) {
      toast.error("Failed to save", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    }
  }

  // Text and PDF file upload
  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.type === "text/plain" || file.name.endsWith(".txt") || file.name.endsWith(".md")) {
      const text = await file.text()
      setInputText(text)
      setPdfFile(null)
      toast.success("File loaded")
    } else if (file.type === "application/pdf") {
      // Check file size (50MB limit)
      const maxSize = 50 * 1024 * 1024 // 50MB in bytes
      if (file.size > maxSize) {
        toast.error("PDF too large", { description: "Maximum file size is 50 MB" })
        e.target.value = ""
        return
      }

      toast.info("Processing PDF...", { description: "This may take a moment" })
      
      try {
        // Convert PDF to base64
        const reader = new FileReader()
        reader.onload = (event) => {
          const base64 = event.target?.result as string
          // Remove data:application/pdf;base64, prefix
          const base64Data = base64.split(",")[1]
          setPdfFile({ name: file.name, base64: base64Data })
          setInputText("") // Clear text input when PDF is loaded
          toast.success("PDF loaded", { description: file.name })
        }
        reader.onerror = () => {
          toast.error("Failed to read PDF", { description: "Please try again" })
        }
        reader.readAsDataURL(file)
      } catch (error) {
        toast.error("Failed to process PDF", { 
          description: error instanceof Error ? error.message : "Unknown error" 
        })
      }
    } else {
      toast.error("Unsupported file type", { description: "Please upload TXT, MD, or PDF files" })
    }
    
    // Reset input
    e.target.value = ""
  }, [])

  const generateFlashcards = async () => {
    if (!inputText.trim() && !pdfFile) {
      toast.warning("Please provide some content")
      return
    }

    // Check API key based on mode
    let geminiApiKey: string | null = null
    if (pdfFile) {
      try {
        geminiApiKey = await getGeminiKey()
      } catch {
        toast.error("Gemini API key not configured", {
          description: "Please ask admin to set up Gemini API key in Settings"
        })
        return
      }
    } else {
      if (!hasValidApiKey()) {
        const { providerName } = getActiveConfig()
        toast.error(`Please set your ${providerName} API key in Settings first`)
        return
      }
    }

    setIsLoading(true)
    setFlashcardSet(null)
    setCurrentCardIndex(0)
    setIsFlipped(false)
    setViewMode("input")

    try {
      // Build user prompt with settings
      const difficultyLabel = DIFFICULTY_LEVELS.find(d => d.id === difficulty)?.label || "Random Mix"
      const settingsText = `SETTINGS:\n- Number of cards: ${cardCount}\n- Difficulty: ${difficultyLabel}`
      
      let content: string
      
      if (pdfFile) {
        // PDF mode: Use Gemini API with base64-encoded PDF
        // Get model from admin settings
        let geminiModel = "gemini-2.0-flash"
        try {
          geminiModel = await getGeminiFlashcardModel()
        } catch {
          console.warn("Failed to get Gemini model, using default")
        }
        
        const ai = new GoogleGenAI({ apiKey: geminiApiKey! })
        
        const contents = [
          {
            role: "user",
            parts: [
              { text: `${flashcardPrompt}\n\n${settingsText}\n\nGenerate flashcards from the following PDF document.` },
              {
                inlineData: {
                  mimeType: "application/pdf",
                  data: pdfFile.base64,
                },
              },
            ],
          },
        ]
        
        const response = await ai.models.generateContent({
          model: geminiModel,
          contents,
        })
        
        content = response.text || ""
      } else {
        // Text mode: Standard API call
        const userPrompt = `${settingsText}\n\nCONTENT:\n${inputText}`
        const response = await callLLM(flashcardPrompt, userPrompt, { temperature: 0.7 })
        
        if (!response.ok) {
          const errorData = await response.json()
          toast.error("API Error", { description: errorData.error?.message || "Request failed" })
          return
        }
        
        const data = await response.json()
        content = data.choices?.[0]?.message?.content || ""
      }

      if (!content) {
        toast.error("No response from API")
        return
      }

      // Parse JSON
      try {
        // Clean up markdown code blocks
        content = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()
        const parsed = JSON.parse(content) as FlashcardSet

        if (parsed.error) {
          toast.error("Cannot generate flashcards", { description: parsed.error })
          return
        }

        if (!parsed.flashcards || parsed.flashcards.length === 0) {
          toast.error("No flashcards generated", { description: "Try providing more detailed content." })
          return
        }

        setFlashcardSet(parsed)
        setViewMode("study")  // Auto-start study mode
        toast.success(`Generated ${parsed.flashcards.length} flashcards!`)
        
        // Auto-save if authenticated
        if (isAuthenticated()) {
          const difficultyLabel = DIFFICULTY_LEVELS.find((d) => d.id === difficulty)?.label || "Random Mix"
          try {
            await createFlashcardSet({
              title: parsed.title,
              source_type: pdfFile ? "pdf" : "text",
              source_name: pdfFile?.name,
              difficulty: difficultyLabel,
              flashcards: parsed.flashcards.map((card) => ({
                front: card.front,
                back: card.back,
                hint: card.hint || undefined,
                category: card.category || undefined,
              })),
            })
            toast.success("Flashcards auto-saved!")
            loadSavedSets() // Refresh the list
          } catch (saveError) {
            console.error("Auto-save failed:", saveError)
            // Don't show error toast - user can manually save later
          }
        }
      } catch {
        toast.error("Failed to parse response", { description: "The AI response was not in the expected format." })
      }
    } catch (error) {
      toast.error("Connection Error", {
        description: error instanceof Error ? error.message : "Failed to connect",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleNextCard = () => {
    if (!flashcardSet || isAnimating) return
    setIsAnimating(true)
    setSlideDirection("left")
    
    setTimeout(() => {
      setIsFlipped(false)
      setCurrentCardIndex((prev) => (prev + 1) % flashcardSet.flashcards.length)
      setSlideDirection(null)
      setIsAnimating(false)
    }, 200)
  }

  const handlePrevCard = () => {
    if (!flashcardSet || isAnimating) return
    setIsAnimating(true)
    setSlideDirection("right")
    
    setTimeout(() => {
      setIsFlipped(false)
      setCurrentCardIndex((prev) => (prev - 1 + flashcardSet.flashcards.length) % flashcardSet.flashcards.length)
      setSlideDirection(null)
      setIsAnimating(false)
    }, 200)
  }

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (viewMode !== "study" || !flashcardSet) return
    
    switch (e.key) {
      case " ":
      case "Enter":
        e.preventDefault()
        setIsFlipped(!isFlipped)
        break
      case "ArrowRight":
      case "n":
        handleNextCard()
        break
      case "ArrowLeft":
      case "p":
        handlePrevCard()
        break
      case "Escape":
        setViewMode("input")
        break
    }
  }, [viewMode, flashcardSet, isFlipped])

  // Download as CSV (Anki/Quizlet compatible)
  const downloadCSV = useCallback(() => {
    if (!flashcardSet) return
    
    // CSV format: Front, Back, Category (Anki compatible)
    const csvContent = flashcardSet.flashcards
      .map(card => {
        const front = `"${card.front.replace(/"/g, '""')}"`
        const back = `"${card.back.replace(/"/g, '""')}"`
        const category = card.category ? `"${card.category.replace(/"/g, '""')}"` : '""'
        return `${front},${back},${category}`
      })
      .join('\n')
    
    const header = 'Front,Back,Category\n'
    const blob = new Blob([header + csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${flashcardSet.title.replace(/[^a-zA-Z0-9\u4e00-\u9fff]/g, '_')}_flashcards.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Downloaded CSV', { description: 'Import to Anki or Quizlet' })
  }, [flashcardSet])

  // Download as JSON (backup/re-import)
  const downloadJSON = useCallback(() => {
    if (!flashcardSet) return
    
    const blob = new Blob([JSON.stringify(flashcardSet, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${flashcardSet.title.replace(/[^a-zA-Z0-9\u4e00-\u9fff]/g, '_')}_flashcards.json`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Downloaded JSON')
  }, [flashcardSet])

  const currentCard = flashcardSet?.flashcards[currentCardIndex]

  return (
    <div className="flex flex-col gap-4 h-full" onKeyDown={handleKeyDown} tabIndex={0}>
      {viewMode === "input" ? (
        /* Input Screen */
        <div className="flex-1 flex flex-col items-center justify-center gap-6 py-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl font-semibold">Turn your materials into flashcards</h2>
            <p className="text-muted-foreground">Upload or paste your study materials to generate flashcards</p>
          </div>

          {/* History Button - Show if authenticated and has saved sets */}
          {isAuthenticated() && savedSets.length > 0 && (
            <Button
              variant="outline"
              onClick={() => setViewMode("history")}
              className="mb-2"
            >
              <Icon icon="lucide:history" className="mr-2 size-4" />
              View Saved Sets ({savedSets.length})
            </Button>
          )}

          <div className="w-full max-w-xl px-4">
            {/* Upload Card */}
            <div className="mb-4">
              <label className="relative flex flex-col items-center justify-center gap-3 p-6 rounded-xl border-2 border-dashed hover:border-primary hover:bg-primary/5 cursor-pointer transition-all group">
                <Icon icon="lucide:upload" className="size-8 text-muted-foreground group-hover:text-primary transition-colors" />
                <div className="text-center">
                  <p className="font-medium">Upload your notes</p>
                  <p className="text-sm text-muted-foreground">TXT, MD, or PDF files (max 50MB)</p>
                </div>
                <input
                  type="file"
                  accept=".txt,.md,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              
              {/* Show loaded PDF */}
              {pdfFile && (
                <div className="mt-3 flex items-center gap-2 p-3 rounded-lg bg-primary/10 border border-primary/20">
                  <Icon icon="lucide:file-text" className="size-5 text-primary" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{pdfFile.name}</p>
                    <p className="text-xs text-muted-foreground">PDF loaded</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    onClick={() => setPdfFile(null)}
                  >
                    <Icon icon="lucide:x" className="size-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Text Input */}
            {!pdfFile && (
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Or type / paste your notes here..."
                className="w-full min-h-[150px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none mb-4"
              />
            )}

            {/* Settings */}
            <div className="flex gap-3 mb-4">
              {/* Card Count */}
              <div className="flex-1 space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Cards</label>
                <Select value={String(cardCount)} onValueChange={(v) => setCardCount(Number(v))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CARD_COUNT_OPTIONS.map((count) => (
                      <SelectItem key={count} value={String(count)}>{count} cards</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Difficulty */}
              <div className="flex-1 space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Difficulty</label>
                <Select value={difficulty} onValueChange={setDifficulty}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DIFFICULTY_LEVELS.map((level) => (
                      <SelectItem key={level.id} value={level.id}>{level.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Generate Button */}
            <Button 
              onClick={generateFlashcards} 
              disabled={isLoading || (!inputText.trim() && !pdfFile)}
              className="w-full"
              size="lg"
            >
              {isLoading ? (
                <>
                  <Spinner className="mr-2" />
                  Generating...
                </>
              ) : (
                <>
                  <Icon icon="lucide:sparkles" className="mr-2 size-4" />
                  Generate Flashcards
                </>
              )}
            </Button>

            {inputText.trim() && !pdfFile && (
              <p className="text-xs text-muted-foreground text-center mt-2">
                {inputText.length} characters
              </p>
            )}
          </div>
        </div>
      ) : viewMode === "history" ? (
        /* History View */
        <div className="flex-1 flex flex-col gap-4 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" onClick={() => setViewMode("input")}>
                <Icon icon="lucide:arrow-left" className="size-5" />
              </Button>
              <h2 className="text-xl font-semibold">Saved Flashcard Sets</h2>
            </div>
            <Button variant="outline" size="sm" onClick={loadSavedSets} disabled={isLoadingSets}>
              <Icon icon="lucide:refresh-cw" className={`size-4 mr-2 ${isLoadingSets ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>

          {isLoadingSets ? (
            <div className="flex-1 flex items-center justify-center">
              <Spinner className="size-8" />
            </div>
          ) : savedSets.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 text-muted-foreground">
              <Icon icon="lucide:folder-open" className="size-16 opacity-50" />
              <p>No saved flashcard sets yet</p>
              <Button variant="outline" onClick={() => setViewMode("input")}>
                Create your first set
              </Button>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {savedSets.map((set) => (
                <div
                  key={set.id}
                  className="group relative rounded-xl border bg-card p-4 hover:border-primary/50 hover:shadow-md transition-all cursor-pointer"
                  onClick={() => openFlashcardSet(set.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium truncate">{set.title}</h3>
                      <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                        <span>{set.total_cards} cards</span>
                        {set.difficulty && (
                          <>
                            <span>•</span>
                            <span>{set.difficulty}</span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">
                        {new Date(set.created_at).toLocaleDateString("zh-TW", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => {
                        e.stopPropagation()
                        openDeleteDialog(set.id)
                      }}
                    >
                      <Icon icon="lucide:trash-2" className="size-4 text-destructive" />
                    </Button>
                  </div>
                  {set.source_name && (
                    <div className="flex items-center gap-1 mt-2 text-xs text-muted-foreground">
                      <Icon icon={set.source_type === "pdf" ? "lucide:file-text" : "lucide:file"} className="size-3" />
                      <span className="truncate">{set.source_name}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Study Mode */
        <div className="flex-1 flex flex-col items-center justify-center gap-6 p-4">
          {/* Progress */}
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span>Card {currentCardIndex + 1} of {flashcardSet?.totalCards}</span>
            {currentCard?.category && (
              <span className="px-2 py-0.5 rounded-full bg-muted">{currentCard.category}</span>
            )}
          </div>

          {/* Flashcard */}
          <div
            className="relative w-full max-w-lg aspect-[3/2] cursor-pointer overflow-hidden"
            onClick={() => !isAnimating && setIsFlipped(!isFlipped)}
          >
            <div
              className="absolute inset-0 transition-all duration-200 ease-out"
              style={{
                transform: slideDirection === "left" 
                  ? "translateX(-100%) scale(0.9)" 
                  : slideDirection === "right" 
                    ? "translateX(100%) scale(0.9)" 
                    : "translateX(0) scale(1)",
                opacity: slideDirection ? 0 : 1
              }}
            >
              {/* Front */}
              <div 
                className="absolute inset-0 rounded-xl border-2 bg-card p-6 flex flex-col items-center justify-center text-center shadow-lg transition-all duration-300"
                style={{ 
                  opacity: isFlipped ? 0 : 1,
                  transform: isFlipped ? "scale(0.95)" : "scale(1)",
                  pointerEvents: isFlipped ? "none" : "auto"
                }}
              >
                <Icon icon="lucide:help-circle" className="size-8 text-primary mb-4" />
                <p className="text-lg font-medium">{currentCard?.front}</p>
                <p className="mt-4 text-xs text-muted-foreground">Click to flip</p>
              </div>

              {/* Back */}
              <div 
                className="absolute inset-0 rounded-xl border-2 border-primary bg-primary/5 p-6 flex flex-col items-center justify-center text-center shadow-lg transition-all duration-300"
                style={{ 
                  opacity: isFlipped ? 1 : 0,
                  transform: isFlipped ? "scale(1)" : "scale(0.95)",
                  pointerEvents: isFlipped ? "auto" : "none"
                }}
              >
                <Icon icon="lucide:lightbulb" className="size-8 text-primary mb-4" />
                <p className="text-lg">{currentCard?.back}</p>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2">
            <Button variant="outline" size="lg" onClick={handlePrevCard}>
              <Icon icon="lucide:chevron-left" className="size-5" />
            </Button>
            
            <div className="flex items-center gap-1">
              <Button variant="ghost" onClick={() => setViewMode("input")}>
                <Icon icon="lucide:plus" className="mr-2 size-4" />
                New
              </Button>
              {isAuthenticated() && savedSets.length > 0 && (
                <Button variant="ghost" onClick={() => setViewMode("history")}>
                  <Icon icon="lucide:history" className="mr-2 size-4" />
                  History
                </Button>
              )}
              {/* Save button */}
              {isAuthenticated() && (
                <Button variant="ghost" onClick={saveCurrentSet}>
                  <Icon icon="lucide:save" className="mr-2 size-4" />
                  Save
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={downloadCSV} title="Download CSV (Anki/Quizlet)">
                <Icon icon="lucide:download" className="size-4" />
              </Button>
            </div>
            
            <Button variant="outline" size="lg" onClick={handleNextCard}>
              <Icon icon="lucide:chevron-right" className="size-5" />
            </Button>
          </div>

          {/* Keyboard hints */}
          <div className="text-xs text-muted-foreground text-center space-x-4">
            <span>Space: Flip</span>
            <span>←→: Navigate</span>
            <span>Esc: Exit</span>
          </div>
        </div>
      )}
      
      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>刪除 Flashcard Set</AlertDialogTitle>
            <AlertDialogDescription>
              確定要刪除這個 flashcard set 嗎？此操作無法復原。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteSet} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              刪除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export function FlashcardGenerator() {
  return (
    <AuthProvider>
      <FlashcardGeneratorContent />
    </AuthProvider>
  )
}
