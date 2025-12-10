import { useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { callLLM, getActiveConfig, hasValidApiKey } from "@/lib/api/config"
import flashcardPrompt from "@/prompts/flashcard-generator.md?raw"
import { GoogleGenAI } from "@google/genai"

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

const DIFFICULTY_LEVELS = [
  { id: "random", label: "Random Mix", description: "Varied difficulty" },
  { id: "easy", label: "Easy", description: "Basic recall" },
  { id: "medium", label: "Medium", description: "Understanding" },
  { id: "hard", label: "Hard", description: "Application" },
  { id: "insane", label: "Insane", description: "Expert level" },
] as const

const CARD_COUNT_OPTIONS = [5, 10, 15, 20, 30, 50] as const

export function FlashcardGenerator() {
  const [inputText, setInputText] = useState("")
  const [flashcardSet, setFlashcardSet] = useState<FlashcardSet | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [currentCardIndex, setCurrentCardIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [studyMode, setStudyMode] = useState(false)
  const [slideDirection, setSlideDirection] = useState<"left" | "right" | null>(null)
  const [isAnimating, setIsAnimating] = useState(false)
  const [cardCount, setCardCount] = useState<number>(10)
  const [difficulty, setDifficulty] = useState<string>("random")
  const [pdfFile, setPdfFile] = useState<{ name: string; base64: string } | null>(null)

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
    if (pdfFile) {
      const geminiApiKey = localStorage.getItem("gemini-api-key")
      if (!geminiApiKey) {
        toast.error("Please set your Gemini API key in Settings first", {
          description: "Gemini API is required for PDF processing"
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
    setStudyMode(false)

    try {
      // Build user prompt with settings
      const difficultyLabel = DIFFICULTY_LEVELS.find(d => d.id === difficulty)?.label || "Random Mix"
      const settingsText = `SETTINGS:\n- Number of cards: ${cardCount}\n- Difficulty: ${difficultyLabel}`
      
      let content: string
      
      if (pdfFile) {
        // PDF mode: Use Gemini API with base64-encoded PDF
        const geminiApiKey = localStorage.getItem("gemini-api-key")!
        const geminiModel = localStorage.getItem("gemini-flashcard-model") || "gemini-2.5-flash-preview-09-2025"
        
        const ai = new GoogleGenAI({ apiKey: geminiApiKey })
        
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
        setStudyMode(true)  // Auto-start study mode
        toast.success(`Generated ${parsed.flashcards.length} flashcards!`)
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
    if (!studyMode || !flashcardSet) return
    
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
        setStudyMode(false)
        break
    }
  }, [studyMode, flashcardSet, isFlipped])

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
      {!studyMode ? (
        /* Input Screen */
        <div className="flex-1 flex flex-col items-center justify-center gap-6 py-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl font-semibold">Turn your materials into flashcards</h2>
            <p className="text-muted-foreground">Upload or paste your study materials to generate flashcards</p>
          </div>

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
              <Button variant="ghost" onClick={() => setStudyMode(false)}>
                <Icon icon="lucide:list" className="mr-2 size-4" />
                All Cards
              </Button>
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
    </div>
  )
}
