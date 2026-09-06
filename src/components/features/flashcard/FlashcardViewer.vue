<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import { toast } from "vue-sonner"
import { Icon } from "@iconify/vue"
import Button from "@/components/ui/Button.vue"
import Spinner from "@/components/ui/Spinner.vue"
import AlertDialog from "@/components/ui/AlertDialog.vue"
import AlertDialogAction from "@/components/ui/AlertDialogAction.vue"
import AlertDialogCancel from "@/components/ui/AlertDialogCancel.vue"
import AlertDialogContent from "@/components/ui/AlertDialogContent.vue"
import AlertDialogDescription from "@/components/ui/AlertDialogDescription.vue"
import AlertDialogFooter from "@/components/ui/AlertDialogFooter.vue"
import AlertDialogHeader from "@/components/ui/AlertDialogHeader.vue"
import AlertDialogTitle from "@/components/ui/AlertDialogTitle.vue"
import { isAuthenticated } from "@/lib/api/auth"
import {
  getFlashcardSet,
  deleteFlashcardSet,
  type Flashcard as SavedFlashcard,
} from "@/lib/api/flashcard"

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

const props = defineProps<{ id: string }>()

const flashcardSet = ref<FlashcardSet | null>(null)
const isLoading = ref(true)
const error = ref<string | null>(null)
const currentCardIndex = ref(0)
const isFlipped = ref(false)
const slideDirection = ref<"left" | "right" | null>(null)
const isAnimating = ref(false)
const showHint = ref(false)
const deleteDialogOpen = ref(false)

const currentCard = computed(() => flashcardSet.value?.flashcards[currentCardIndex.value])

const progressWidth = computed(() => {
  const total = flashcardSet.value?.flashcards.length ?? 0
  if (!total) return "0%"
  return `${((currentCardIndex.value + 1) / total) * 100}%`
})

const isLastCard = computed(
  () => currentCardIndex.value === (flashcardSet.value?.flashcards.length ?? 0) - 1
)

const slideTransform = computed(() => {
  if (slideDirection.value === "left") return "translateX(-100%) scale(0.9)"
  if (slideDirection.value === "right") return "translateX(100%) scale(0.9)"
  return "translateX(0) scale(1)"
})

async function loadFlashcardSet() {
  if (!props.id) {
    error.value = "No flashcard set ID provided"
    isLoading.value = false
    return
  }

  if (!isAuthenticated()) {
    error.value = "Please login to view flashcards"
    isLoading.value = false
    return
  }

  try {
    isLoading.value = true
    error.value = null
    const savedSet = await getFlashcardSet(props.id)

    flashcardSet.value = {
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
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Failed to load flashcard set"
    toast.error("Failed to load flashcard set", {
      description: err instanceof Error ? err.message : "Unknown error",
    })
  } finally {
    isLoading.value = false
  }
}

async function confirmDelete() {
  if (!props.id) return
  try {
    await deleteFlashcardSet(props.id)
    toast.success("Flashcard set deleted")
    window.location.href = "/flashcard"
  } catch (err) {
    toast.error("Failed to delete", {
      description: err instanceof Error ? err.message : "Unknown error",
    })
  } finally {
    deleteDialogOpen.value = false
  }
}

function goToNextCard() {
  if (!flashcardSet.value || isAnimating.value) return
  if (currentCardIndex.value >= flashcardSet.value.flashcards.length - 1) return

  isAnimating.value = true
  slideDirection.value = "left"
  isFlipped.value = false
  showHint.value = false

  setTimeout(() => {
    currentCardIndex.value += 1
    slideDirection.value = null
    isAnimating.value = false
  }, 200)
}

function goToPrevCard() {
  if (!flashcardSet.value || isAnimating.value) return
  if (currentCardIndex.value <= 0) return

  isAnimating.value = true
  slideDirection.value = "right"
  isFlipped.value = false
  showHint.value = false

  setTimeout(() => {
    currentCardIndex.value -= 1
    slideDirection.value = null
    isAnimating.value = false
  }, 200)
}

function goBack() {
  window.location.href = "/flashcard"
}

function flipCard() {
  isFlipped.value = !isFlipped.value
}

function restart() {
  currentCardIndex.value = 0
  isFlipped.value = false
}

function onKeydown(e: KeyboardEvent) {
  // Shortcuts must not fire while the user is typing.
  const t = e.target as HTMLElement
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable) {
    return
  }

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
      showHint.value = !showHint.value
      break
  }
}

onMounted(() => {
  loadFlashcardSet()
  window.addEventListener("keydown", onKeydown)
})
onUnmounted(() => window.removeEventListener("keydown", onKeydown))
</script>

<template>
  <div v-if="isLoading" class="flex flex-col items-center justify-center min-h-[400px] gap-4">
    <Spinner class="h-8 w-8" />
    <p class="text-muted-foreground">Loading flashcards...</p>
  </div>

  <div v-else-if="error" class="flex flex-col items-center justify-center min-h-[400px] gap-4">
    <Icon icon="lucide:alert-circle" class="h-12 w-12 text-destructive" />
    <p class="text-destructive">{{ error }}</p>
    <Button variant="outline" @click="goBack">
      <Icon icon="lucide:arrow-left" class="mr-2 h-4 w-4" />
      Back to Flashcards
    </Button>
  </div>

  <div
    v-else-if="!flashcardSet || !currentCard"
    class="flex flex-col items-center justify-center min-h-[400px] gap-4"
  >
    <Icon icon="lucide:file-question" class="h-12 w-12 text-muted-foreground" />
    <p class="text-muted-foreground">Flashcard set not found</p>
    <Button variant="outline" @click="goBack">
      <Icon icon="lucide:arrow-left" class="mr-2 h-4 w-4" />
      Back to Flashcards
    </Button>
  </div>

  <div v-else class="w-full max-w-4xl mx-auto space-y-6">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-3">
        <Button variant="ghost" size="icon" @click="goBack">
          <Icon icon="lucide:arrow-left" class="h-5 w-5" />
        </Button>
        <div>
          <h2 class="preserve-case text-xl font-bold">{{ flashcardSet.title }}</h2>
          <div class="flex items-center gap-2 text-sm text-muted-foreground">
            <span
              v-if="flashcardSet.difficulty"
              class="px-2 py-0.5 bg-primary/10 rounded-full text-xs"
            >
              {{ flashcardSet.difficulty }}
            </span>
            <span>{{ flashcardSet.totalCards }} cards</span>
            <template v-if="flashcardSet.sourceType">
              <span>•</span>
              <span class="capitalize">{{ flashcardSet.sourceType }}</span>
            </template>
          </div>
        </div>
      </div>

      <Button
        variant="ghost"
        size="icon"
        class="text-destructive hover:text-destructive"
        @click="deleteDialogOpen = true"
      >
        <Icon icon="lucide:trash-2" class="h-5 w-5" />
      </Button>
    </div>

    <div class="w-full bg-muted rounded-full h-2">
      <div
        class="bg-primary h-2 rounded-full transition-[width] duration-300"
        :style="{ width: progressWidth }"
      />
    </div>

    <div class="text-center text-sm text-muted-foreground">
      Card {{ currentCardIndex + 1 }} of {{ flashcardSet.flashcards.length }}
    </div>

    <div
      class="relative w-full max-w-2xl mx-auto aspect-[3/2] cursor-pointer overflow-hidden"
      @click="flipCard"
    >
      <div
        class="absolute inset-0 transition-[transform,opacity] duration-200 ease-out"
        :style="{ transform: slideTransform, opacity: slideDirection ? 0 : 1 }"
      >
        <div
          class="absolute inset-0 rounded-2xl border-2 bg-card p-8 flex flex-col items-center justify-center text-center shadow-lg transition-[opacity,transform] duration-300"
          :style="{
            opacity: isFlipped ? 0 : 1,
            transform: isFlipped ? 'scale(0.95)' : 'scale(1)',
            pointerEvents: isFlipped ? 'none' : 'auto',
          }"
        >
          <span
            v-if="currentCard.category"
            class="preserve-case absolute top-4 left-4 text-xs px-2 py-1 bg-muted rounded-full text-muted-foreground"
          >
            {{ currentCard.category }}
          </span>
          <Icon icon="lucide:help-circle" class="h-10 w-10 text-primary mb-4" />
          <p class="preserve-case text-xl md:text-2xl font-medium leading-relaxed">
            {{ currentCard.front }}
          </p>
          <p class="mt-4 text-sm text-muted-foreground">Click to flip</p>
        </div>

        <div
          class="absolute inset-0 rounded-2xl border-2 border-primary bg-primary/5 p-8 flex flex-col items-center justify-center text-center shadow-lg transition-[opacity,transform] duration-300"
          :style="{
            opacity: isFlipped ? 1 : 0,
            transform: isFlipped ? 'scale(1)' : 'scale(0.95)',
            pointerEvents: isFlipped ? 'auto' : 'none',
          }"
        >
          <Icon icon="lucide:lightbulb" class="h-10 w-10 text-primary mb-4" />
          <p class="preserve-case text-xl md:text-2xl font-medium leading-relaxed">
            {{ currentCard.back }}
          </p>
          <p class="mt-4 text-sm text-muted-foreground">Click to flip back</p>
        </div>
      </div>
    </div>

    <div v-if="currentCard.hint" class="text-center">
      <Button variant="ghost" size="sm" class="text-muted-foreground" @click="showHint = !showHint">
        <Icon icon="lucide:lightbulb" class="mr-2 h-4 w-4" />
        {{ showHint ? "Hide Hint" : "Show Hint" }}
      </Button>
      <p v-if="showHint" class="preserve-case mt-2 text-sm text-muted-foreground italic">
        {{ currentCard.hint }}
      </p>
    </div>

    <div class="flex items-center justify-center gap-4">
      <Button
        variant="outline"
        size="lg"
        :disabled="currentCardIndex === 0 || isAnimating"
        @click="goToPrevCard"
      >
        <Icon icon="lucide:chevron-left" class="mr-2 h-5 w-5" />
        Previous
      </Button>

      <Button variant="outline" size="lg" @click="flipCard">
        <Icon icon="lucide:rotate-3d" class="mr-2 h-5 w-5" />
        Flip
      </Button>

      <Button variant="outline" size="lg" :disabled="isLastCard || isAnimating" @click="goToNextCard">
        Next
        <Icon icon="lucide:chevron-right" class="ml-2 h-5 w-5" />
      </Button>
    </div>

    <div class="text-center text-xs text-muted-foreground space-x-4">
      <span>← → Navigate</span>
      <span>Space/Enter: Flip</span>
      <span>H: Toggle Hint</span>
    </div>

    <div
      v-if="isLastCard && isFlipped"
      class="text-center p-6 bg-success/10 rounded-xl border border-success/30"
    >
      <Icon icon="lucide:party-popper" class="h-8 w-8 mx-auto mb-2 text-success" />
      <p class="text-lg font-medium text-success">🎉 You've completed all cards!</p>
      <Button variant="outline" size="sm" class="mt-4" @click="restart">
        <Icon icon="lucide:refresh-cw" class="mr-2 h-4 w-4" />
        Study Again
      </Button>
    </div>

    <AlertDialog v-model:open="deleteDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Flashcard Set</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete this flashcard set? This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="confirmDelete"
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
