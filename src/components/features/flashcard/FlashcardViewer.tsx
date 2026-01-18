import { useState, useCallback, useEffect } from "react"
import { Button } from "@/components/ui/button"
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
import { isAuthenticated } from "@/lib/api/auth"
import {
  getFlashcardSet,
  deleteFlashcardSet,
  type FlashcardSet as SavedFlashcardSet,
  type Flashcard as SavedFlashcard,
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
  difficulty?: string
  sourceType?: string
  sourceName?: string
  createdAt?: string
  flashcards: Flashcard[]
}

function FlashcardViewerContent({ id }: { id: string }) {
  const [flashcardSet, setFlashcardSet] = useState<FlashcardSet | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentCardIndex, setCurrentCardIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [slideDirection, setSlideDirection] = useState<"left" | "right" | null>(null)
  const [isAnimating, setIsAnimating] = useState(false)
  const [showHint, setShowHint] = useState(false)
  
  // Delete confirmation dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)

  // Load the flashcard set
  const loadFlashcardSet = useCallback(async () => {
    if (!id) {
      setError("No flashcard set ID provided")
      setIsLoading(false)
      return
    }

    if (!isAuthenticated()) {
      setError("Please login to view flashcards")
      setIsLoading(false)
      return
    }

    try {
      setIsLoading(true)
      setError(null)
      const savedSet = await getFlashcardSet(id)
      
      // Convert to local format
      const localSet: FlashcardSet = {
        title: savedSet.title,
        totalCards: savedSet.total_cards,
        difficulty: savedSet.difficulty,
        sourceType: savedSet.source_type,
        sourceName: savedSet.source_name,
        createdAt: savedSet.created_at,
        flashcards: (savedSet.flashcards || []).map((card: SavedFlashcard, index: number) => ({
          id: index + 1,
          front: card.front,
          back: card.back,
          hint: card.hint || null,
          category: card.category || null,
        })),
      }
      
      setFlashcardSet(localSet)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load flashcard set")
      toast.error("Failed to load flashcard set", {
        description: err instanceof Error ? err.message : "Unknown error",
      })
    } finally {
      setIsLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadFlashcardSet()
  }, [loadFlashcardSet])

  // Confirm delete the flashcard set
  const confirmDelete = async () => {
    if (!id) return

    try {
      await deleteFlashcardSet(id)
      toast.success("Flashcard set deleted")
      window.location.href = "/flashcard"
    } catch (err) {
      toast.error("Failed to delete", {
        description: err instanceof Error ? err.message : "Unknown error",
      })
    } finally {
      setDeleteDialogOpen(false)
    }
  }

  // Card navigation
  const goToNextCard = useCallback(() => {
    if (!flashcardSet || isAnimating) return
    if (currentCardIndex >= flashcardSet.flashcards.length - 1) return

    setIsAnimating(true)
    setSlideDirection("left")
    setIsFlipped(false)
    setShowHint(false)

    setTimeout(() => {
      setCurrentCardIndex((prev) => prev + 1)
      setSlideDirection(null)
      setIsAnimating(false)
    }, 200)
  }, [flashcardSet, currentCardIndex, isAnimating])

  const goToPrevCard = useCallback(() => {
    if (!flashcardSet || isAnimating) return
    if (currentCardIndex <= 0) return

    setIsAnimating(true)
    setSlideDirection("right")
    setIsFlipped(false)
    setShowHint(false)

    setTimeout(() => {
      setCurrentCardIndex((prev) => prev - 1)
      setSlideDirection(null)
      setIsAnimating(false)
    }, 200)
  }, [flashcardSet, currentCardIndex, isAnimating])

  const flipCard = useCallback(() => {
    setIsFlipped((prev) => !prev)
  }, [])

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return

      switch (e.key) {
        case "ArrowLeft":
          e.preventDefault()
          goToPrevCard()
          break
        case "ArrowRight":
          e.preventDefault()
          goToNextCard()
          break
        case " ":
        case "Enter":
          e.preventDefault()
          flipCard()
          break
        case "h":
        case "H":
          setShowHint((prev) => !prev)
          break
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [goToNextCard, goToPrevCard, flipCard])

  // Loading state
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Spinner className="h-8 w-8" />
        <p className="text-muted-foreground">Loading flashcards...</p>
      </div>
    )
  }

  // Error state
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Icon icon="lucide:alert-circle" className="h-12 w-12 text-destructive" />
        <p className="text-destructive">{error}</p>
        <Button variant="outline" onClick={() => window.location.href = "/flashcard"}>
          <Icon icon="lucide:arrow-left" className="mr-2 h-4 w-4" />
          Back to Flashcards
        </Button>
      </div>
    )
  }

  // No flashcard set
  if (!flashcardSet) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Icon icon="lucide:file-question" className="h-12 w-12 text-muted-foreground" />
        <p className="text-muted-foreground">Flashcard set not found</p>
        <Button variant="outline" onClick={() => window.location.href = "/flashcard"}>
          <Icon icon="lucide:arrow-left" className="mr-2 h-4 w-4" />
          Back to Flashcards
        </Button>
      </div>
    )
  }

  const currentCard = flashcardSet.flashcards[currentCardIndex]

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => window.location.href = "/flashcard"}>
            <Icon icon="lucide:arrow-left" className="h-5 w-5" />
          </Button>
          <div>
            <h2 className="text-xl font-bold">{flashcardSet.title}</h2>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              {flashcardSet.difficulty && (
                <span className="px-2 py-0.5 bg-primary/10 rounded-full text-xs">
                  {flashcardSet.difficulty}
                </span>
              )}
              <span>{flashcardSet.totalCards} cards</span>
              {flashcardSet.sourceType && (
                <>
                  <span>•</span>
                  <span className="capitalize">{flashcardSet.sourceType}</span>
                </>
              )}
            </div>
          </div>
        </div>
        
        <Button variant="ghost" size="icon" onClick={() => setDeleteDialogOpen(true)} className="text-destructive hover:text-destructive">
          <Icon icon="lucide:trash-2" className="h-5 w-5" />
        </Button>
      </div>

      {/* Progress bar */}
      <div className="w-full bg-muted rounded-full h-2">
        <div
          className="bg-primary h-2 rounded-full transition-all duration-300"
          style={{ width: `${((currentCardIndex + 1) / flashcardSet.flashcards.length) * 100}%` }}
        />
      </div>

      {/* Card counter */}
      <div className="text-center text-sm text-muted-foreground">
        Card {currentCardIndex + 1} of {flashcardSet.flashcards.length}
      </div>

      {/* Flashcard */}
      <div
        className="relative w-full max-w-2xl mx-auto aspect-[3/2] cursor-pointer overflow-hidden"
        onClick={flipCard}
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
            className="absolute inset-0 rounded-2xl border-2 bg-card p-8 flex flex-col items-center justify-center text-center shadow-lg transition-all duration-300"
            style={{ 
              opacity: isFlipped ? 0 : 1,
              transform: isFlipped ? "scale(0.95)" : "scale(1)",
              pointerEvents: isFlipped ? "none" : "auto"
            }}
          >
            {currentCard.category && (
              <span className="absolute top-4 left-4 text-xs px-2 py-1 bg-muted rounded-full text-muted-foreground">
                {currentCard.category}
              </span>
            )}
            <Icon icon="lucide:help-circle" className="h-10 w-10 text-primary mb-4" />
            <p className="text-xl md:text-2xl font-medium leading-relaxed">{currentCard.front}</p>
            <p className="mt-4 text-sm text-muted-foreground">Click to flip</p>
          </div>

          {/* Back */}
          <div 
            className="absolute inset-0 rounded-2xl border-2 border-primary bg-primary/5 p-8 flex flex-col items-center justify-center text-center shadow-lg transition-all duration-300"
            style={{ 
              opacity: isFlipped ? 1 : 0,
              transform: isFlipped ? "scale(1)" : "scale(0.95)",
              pointerEvents: isFlipped ? "auto" : "none"
            }}
          >
            <Icon icon="lucide:lightbulb" className="h-10 w-10 text-primary mb-4" />
            <p className="text-xl md:text-2xl font-medium leading-relaxed">{currentCard.back}</p>
            <p className="mt-4 text-sm text-muted-foreground">Click to flip back</p>
          </div>
        </div>
      </div>

      {/* Hint */}
      {currentCard.hint && (
        <div className="text-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowHint((prev) => !prev)}
            className="text-muted-foreground"
          >
            <Icon icon="lucide:lightbulb" className="mr-2 h-4 w-4" />
            {showHint ? "Hide Hint" : "Show Hint"}
          </Button>
          {showHint && (
            <p className="mt-2 text-sm text-muted-foreground italic">{currentCard.hint}</p>
          )}
        </div>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-center gap-4">
        <Button
          variant="outline"
          size="lg"
          onClick={goToPrevCard}
          disabled={currentCardIndex === 0 || isAnimating}
        >
          <Icon icon="lucide:chevron-left" className="mr-2 h-5 w-5" />
          Previous
        </Button>
        
        <Button
          variant="outline"
          size="lg"
          onClick={flipCard}
        >
          <Icon icon="lucide:rotate-3d" className="mr-2 h-5 w-5" />
          Flip
        </Button>
        
        <Button
          variant="outline"
          size="lg"
          onClick={goToNextCard}
          disabled={currentCardIndex === flashcardSet.flashcards.length - 1 || isAnimating}
        >
          Next
          <Icon icon="lucide:chevron-right" className="ml-2 h-5 w-5" />
        </Button>
      </div>

      {/* Keyboard shortcuts help */}
      <div className="text-center text-xs text-muted-foreground space-x-4">
        <span>← → Navigate</span>
        <span>Space/Enter: Flip</span>
        <span>H: Toggle Hint</span>
      </div>

      {/* Completion message */}
      {currentCardIndex === flashcardSet.flashcards.length - 1 && isFlipped && (
        <div className="text-center p-6 bg-green-500/10 rounded-xl border border-green-500/30">
          <Icon icon="lucide:party-popper" className="h-8 w-8 mx-auto mb-2 text-green-500" />
          <p className="text-lg font-medium text-green-500">
            🎉 You&apos;ve completed all cards!
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => {
              setCurrentCardIndex(0)
              setIsFlipped(false)
            }}
          >
            <Icon icon="lucide:refresh-cw" className="mr-2 h-4 w-4" />
            Study Again
          </Button>
        </div>
      )}
      
      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Flashcard Set</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this flashcard set? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export function FlashcardViewer(props: { id: string }) {
  return (
    <AuthProvider>
      <FlashcardViewerContent {...props} />
    </AuthProvider>
  )
}
