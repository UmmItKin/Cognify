import { useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Icon } from "@iconify/react"
import { callLLM, getActiveConfig, hasValidApiKey } from "@/lib/api/config"
import flashcardPrompt from "@/prompts/flashcard-generator.md?raw"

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

  // Text file upload
  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.type === "text/plain" || file.name.endsWith(".txt") || file.name.endsWith(".md")) {
      const text = await file.text()
      setInputText(text)
      toast.success("File loaded")
    } else if (file.type === "application/pdf") {
      toast.error("PDF not supported", { 
        description: "Please copy text from your PDF and paste it here." 
      })
    } else {
      toast.error("Unsupported file type", { description: "Please upload TXT or MD files, or paste text directly." })
    }
    
    // Reset input
    e.target.value = ""
  }, [])

  const generateFlashcards = async () => {
    if (!inputText.trim()) {
      toast.warning("Please provide some content")
      return
    }

    if (!hasValidApiKey()) {
      const { providerName } = getActiveConfig()
      toast.error(`Please set your ${providerName} API key in Settings first`)
      return
    }

    setIsLoading(true)
    setFlashcardSet(null)
    setCurrentCardIndex(0)
    setIsFlipped(false)
    setStudyMode(false)

    try {
      // Build user prompt with settings
      const difficultyLabel = DIFFICULTY_LEVELS.find(d => d.id === difficulty)?.label || "Random Mix"
      const userPrompt = `SETTINGS:\n- Number of cards: ${cardCount}\n- Difficulty: ${difficultyLabel}\n\nCONTENT:\n${inputText}`
      
      const response = await callLLM(flashcardPrompt, userPrompt, { temperature: 0.7 })

      if (!response.ok) {
        const errorData = await response.json()
        toast.error("API Error", { description: errorData.error?.message || "Request failed" })
        return
      }

      const data = await response.json()
      let content = data.choices?.[0]?.message?.content || ""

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

  const currentCard = flashcardSet?.flashcards[currentCardIndex]

  // Show welcome screen if no content yet
  const showWelcome = !inputText.trim() && !flashcardSet && !isLoading

  return (
    <div className="flex flex-col gap-4 h-full" onKeyDown={handleKeyDown} tabIndex={0}>
      {!studyMode ? (
        <>
          {showWelcome ? (
            /* Welcome / Upload Screen */
            <div className="flex-1 flex flex-col items-center justify-center gap-6 py-12">
              <div className="text-center space-y-2">
                <h2 className="text-2xl font-semibold">What do you want to learn?</h2>
                <p className="text-muted-foreground">Upload your study materials to generate flashcards</p>
              </div>

              <div className="w-full max-w-xl px-4">
                {/* Upload Cards */}
                <div className="grid grid-cols-2 gap-4 mb-6">
                  {/* Upload Card */}
                  <label className="relative flex flex-col items-start gap-3 p-5 rounded-xl border-2 border-dashed hover:border-primary hover:bg-primary/5 cursor-pointer transition-all group">
                    <Icon icon="lucide:upload" className="size-7 text-muted-foreground group-hover:text-primary transition-colors" />
                    <div>
                      <p className="font-medium">Upload</p>
                      <p className="text-sm text-muted-foreground">TXT, MD files</p>
                    </div>
                    <input
                      type="file"
                      accept=".txt,.md"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>

                  {/* Paste Card */}
                  <button
                    onClick={() => {
                      navigator.clipboard.readText().then((text) => {
                        if (text) {
                          setInputText(text)
                          toast.success("Pasted from clipboard")
                        } else {
                          toast.info("Clipboard is empty", { description: "Type your notes in the text area below" })
                        }
                      }).catch(() => {
                        toast.info("Click the text area below to paste your notes")
                      })
                    }}
                    className="relative flex flex-col items-start gap-3 p-5 rounded-xl border-2 border-dashed hover:border-primary hover:bg-primary/5 cursor-pointer transition-all group text-left"
                  >
                    <Icon icon="lucide:clipboard-paste" className="size-7 text-muted-foreground group-hover:text-primary transition-colors" />
                    <div>
                      <p className="font-medium">Paste</p>
                      <p className="text-sm text-muted-foreground">From clipboard</p>
                    </div>
                  </button>
                </div>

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

                {/* Text Input */}
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Or type / paste your notes here..."
                  className="w-full min-h-[120px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                />
              </div>
            </div>
          ) : (
            /* Content Editor */
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <label className="flex items-center gap-2 px-4 py-2 rounded-full border bg-primary/10 hover:bg-primary/20 text-primary cursor-pointer transition-colors">
                  <Icon icon="lucide:upload" className="size-4" />
                  <span className="text-sm font-medium">Upload</span>
                  <input
                    type="file"
                    accept=".txt,.md"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                <Button variant="ghost" size="sm" onClick={() => setInputText("")}>
                  <Icon icon="lucide:x" className="size-4 mr-1" />
                  Clear
                </Button>
              </div>

              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Paste your lecture notes, textbook content, or study material here..."
                className="w-full min-h-[200px] rounded-lg border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
              />

              {/* Settings Row */}
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm text-muted-foreground">
                  {inputText.length} characters
                </span>

                <div className="flex items-center gap-2">
                  <Select value={String(cardCount)} onValueChange={(v) => setCardCount(Number(v))}>
                    <SelectTrigger size="sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CARD_COUNT_OPTIONS.map((count) => (
                        <SelectItem key={count} value={String(count)}>{count} cards</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={difficulty} onValueChange={setDifficulty}>
                    <SelectTrigger size="sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DIFFICULTY_LEVELS.map((level) => (
                        <SelectItem key={level.id} value={level.id}>{level.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex-1" />

                <Button onClick={generateFlashcards} disabled={isLoading || !inputText.trim()}>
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
              </div>
            </div>
          )}

          {/* Flashcard List Preview */}
          {flashcardSet && (
            <div className="flex-1 overflow-auto">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-semibold">{flashcardSet.title}</h3>
                  <p className="text-sm text-muted-foreground">{flashcardSet.totalCards} cards</p>
                </div>
                <Button onClick={() => setStudyMode(true)}>
                  <Icon icon="lucide:play" className="mr-2 size-4" />
                  Start Study
                </Button>
              </div>

              <div className="grid gap-3">
                {flashcardSet.flashcards.map((card, index) => (
                  <div
                    key={card.id}
                    className="p-4 rounded-lg border bg-card hover:bg-accent/50 cursor-pointer transition-colors"
                    onClick={() => {
                      setCurrentCardIndex(index)
                      setStudyMode(true)
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex items-center justify-center size-6 rounded-full bg-primary/10 text-primary text-xs font-medium shrink-0">
                        {card.id}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm">{card.front}</p>
                        {card.category && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-muted text-xs text-muted-foreground">
                            {card.category}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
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
          <div className="flex items-center gap-4">
            <Button variant="outline" size="lg" onClick={handlePrevCard}>
              <Icon icon="lucide:chevron-left" className="size-5" />
            </Button>
            <Button variant="ghost" onClick={() => setStudyMode(false)}>
              <Icon icon="lucide:list" className="mr-2 size-4" />
              All Cards
            </Button>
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
