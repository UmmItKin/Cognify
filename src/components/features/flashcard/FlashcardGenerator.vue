<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import { toast } from "vue-sonner"
import { Icon } from "@iconify/vue"
import { GoogleGenAI } from "@google/genai"
import Button from "@/components/ui/Button.vue"
import Spinner from "@/components/ui/Spinner.vue"
import Select from "@/components/ui/Select.vue"
import SelectContent from "@/components/ui/SelectContent.vue"
import SelectItem from "@/components/ui/SelectItem.vue"
import SelectTrigger from "@/components/ui/SelectTrigger.vue"
import SelectValue from "@/components/ui/SelectValue.vue"
import AlertDialog from "@/components/ui/AlertDialog.vue"
import AlertDialogAction from "@/components/ui/AlertDialogAction.vue"
import AlertDialogCancel from "@/components/ui/AlertDialogCancel.vue"
import AlertDialogContent from "@/components/ui/AlertDialogContent.vue"
import AlertDialogDescription from "@/components/ui/AlertDialogDescription.vue"
import AlertDialogFooter from "@/components/ui/AlertDialogFooter.vue"
import AlertDialogHeader from "@/components/ui/AlertDialogHeader.vue"
import AlertDialogTitle from "@/components/ui/AlertDialogTitle.vue"
import { callLLM, getActiveConfig, hasValidApiKey } from "@/lib/api/config"
import flashcardPrompt from "@/prompts/flashcard-generator.md?raw"
import { isAuthenticated } from "@/lib/api/auth"
import { getGeminiKey, getGeminiFlashcardModel } from "@/lib/api/settings"
import {
  getFlashcardSets,
  createFlashcardSet,
  deleteFlashcardSet,
  type FlashcardSet as SavedFlashcardSet,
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
  flashcards: Flashcard[]
  error?: string
}

type ViewMode = "input" | "study" | "history"

const DIFFICULTY_LEVELS = [
  { id: "random", label: "Random Mix" },
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
  { id: "insane", label: "Insane" },
] as const

const CARD_COUNT_OPTIONS = [5, 10, 15, 20, 30, 50] as const

const MAX_PDF_BYTES = 50 * 1024 * 1024

const inputText = ref("")
const flashcardSet = ref<FlashcardSet | null>(null)
const isLoading = ref(false)
const currentCardIndex = ref(0)
const isFlipped = ref(false)
const viewMode = ref<ViewMode>("input")
const slideDirection = ref<"left" | "right" | null>(null)
const isAnimating = ref(false)
const cardCount = ref(10)
const difficulty = ref<string>("random")
const pdfFile = ref<{ name: string; base64: string } | null>(null)

const savedSets = ref<SavedFlashcardSet[]>([])
const isLoadingSets = ref(false)
const deleteDialogOpen = ref(false)
const setToDelete = ref<string | null>(null)

const authed = ref(false)

const currentCard = computed(() => flashcardSet.value?.flashcards[currentCardIndex.value])

const difficultyLabel = computed(
  () => DIFFICULTY_LEVELS.find((d) => d.id === difficulty.value)?.label || "Random Mix"
)

const slideTransform = computed(() => {
  if (slideDirection.value === "left") return "translateX(-100%) scale(0.9)"
  if (slideDirection.value === "right") return "translateX(100%) scale(0.9)"
  return "translateX(0) scale(1)"
})

async function loadSavedSets() {
  if (!isAuthenticated()) return
  isLoadingSets.value = true
  try {
    const response = await getFlashcardSets(50, 0)
    savedSets.value = response.sets || []
  } catch (error) {
    console.error("Failed to load saved sets:", error)
  } finally {
    isLoadingSets.value = false
  }
}

function openFlashcardSet(setId: string) {
  window.location.href = `/flashcard/${setId}`
}

function openDeleteDialog(setId: string) {
  setToDelete.value = setId
  deleteDialogOpen.value = true
}

async function confirmDeleteSet() {
  if (!setToDelete.value) return
  try {
    await deleteFlashcardSet(setToDelete.value)
    savedSets.value = savedSets.value.filter((s) => s.id !== setToDelete.value)
    toast.success("Flashcard set deleted")
  } catch (error) {
    toast.error("Failed to delete", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  } finally {
    deleteDialogOpen.value = false
    setToDelete.value = null
  }
}

/** Shared by the manual Save button and the post-generation auto-save. */
function setPayload(set: FlashcardSet) {
  return {
    title: set.title,
    source_type: pdfFile.value ? "pdf" : "text",
    source_name: pdfFile.value?.name,
    difficulty: difficultyLabel.value,
    flashcards: set.flashcards.map((card) => ({
      front: card.front,
      back: card.back,
      hint: card.hint || undefined,
      category: card.category || undefined,
    })),
  }
}

async function saveCurrentSet() {
  if (!flashcardSet.value || !isAuthenticated()) {
    toast.error("Please login to save flashcards")
    return
  }
  try {
    await createFlashcardSet(setPayload(flashcardSet.value))
    toast.success("Flashcards saved!")
    loadSavedSets()
  } catch (error) {
    toast.error("Failed to save", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  }
}

async function handleFileUpload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  if (file.type === "text/plain" || file.name.endsWith(".txt") || file.name.endsWith(".md")) {
    inputText.value = await file.text()
    pdfFile.value = null
    toast.success("File loaded")
  } else if (file.type === "application/pdf") {
    if (file.size > MAX_PDF_BYTES) {
      toast.error("PDF too large", { description: "Maximum file size is 50 MB" })
      input.value = ""
      return
    }

    toast.info("Processing PDF...", { description: "This may take a moment" })

    const reader = new FileReader()
    reader.onload = (event) => {
      const base64 = event.target?.result as string
      pdfFile.value = { name: file.name, base64: base64.split(",")[1] }
      inputText.value = ""
      toast.success("PDF loaded", { description: file.name })
    }
    reader.onerror = () => toast.error("Failed to read PDF", { description: "Please try again" })
    reader.readAsDataURL(file)
  } else {
    toast.error("Unsupported file type", { description: "Please upload TXT, MD, or PDF files" })
  }

  input.value = ""
}

async function generateFlashcards() {
  if (!inputText.value.trim() && !pdfFile.value) {
    toast.warning("Please provide some content")
    return
  }

  let geminiApiKey: string | null = null
  if (pdfFile.value) {
    try {
      geminiApiKey = await getGeminiKey()
    } catch {
      toast.error("Gemini API key not configured", {
        description: "Please ask admin to set up Gemini API key in Settings",
      })
      return
    }
  } else if (!hasValidApiKey()) {
    const { providerName } = getActiveConfig()
    toast.error(`Please set your ${providerName} API key in Settings first`)
    return
  }

  isLoading.value = true
  flashcardSet.value = null
  currentCardIndex.value = 0
  isFlipped.value = false
  viewMode.value = "input"

  try {
    const settingsText = `SETTINGS:\n- Number of cards: ${cardCount.value}\n- Difficulty: ${difficultyLabel.value}`
    let content: string

    if (pdfFile.value) {
      // PDF goes to Gemini directly: the backend proxy has no file input.
      let geminiModel = "gemini-2.0-flash"
      try {
        geminiModel = await getGeminiFlashcardModel()
      } catch {
        console.warn("Failed to get Gemini model, using default")
      }

      const ai = new GoogleGenAI({ apiKey: geminiApiKey! })
      const response = await ai.models.generateContent({
        model: geminiModel,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `${flashcardPrompt}\n\n${settingsText}\n\nGenerate flashcards from the following PDF document.`,
              },
              { inlineData: { mimeType: "application/pdf", data: pdfFile.value.base64 } },
            ],
          },
        ],
      })
      content = response.text || ""
    } else {
      const response = await callLLM(
        flashcardPrompt,
        `${settingsText}\n\nCONTENT:\n${inputText.value}`,
        { temperature: 0.7 }
      )

      if (!response.ok) {
        console.error("Flashcard request failed", response.status, await response.text())
        toast.error("Could not reach the AI service", {
          description: "Please try again in a moment.",
        })
        return
      }

      const data = await response.json()
      content = data.choices?.[0]?.message?.content || ""
    }

    if (!content) {
      toast.error("No response from the AI service")
      return
    }

    try {
      content = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()
      const parsed = JSON.parse(content) as FlashcardSet

      if (parsed.error) {
        toast.error("Cannot generate flashcards", { description: parsed.error })
        return
      }
      if (!parsed.flashcards?.length) {
        toast.error("No flashcards generated", {
          description: "Try providing more detailed content.",
        })
        return
      }

      flashcardSet.value = parsed
      viewMode.value = "study"
      toast.success(`Generated ${parsed.flashcards.length} flashcards!`)

      if (isAuthenticated()) {
        try {
          await createFlashcardSet(setPayload(parsed))
          toast.success("Flashcards auto-saved!")
          loadSavedSets()
        } catch (saveError) {
          // Non-fatal: the manual Save button is still available.
          console.error("Auto-save failed:", saveError)
        }
      }
    } catch {
      toast.error("Failed to parse response", {
        description: "The AI response was not in the expected format.",
      })
    }
  } catch (error) {
    toast.error("Connection Error", {
      description: error instanceof Error ? error.message : "Failed to connect",
    })
  } finally {
    isLoading.value = false
  }
}

function handleNextCard() {
  if (!flashcardSet.value || isAnimating.value) return
  const total = flashcardSet.value.flashcards.length
  isAnimating.value = true
  slideDirection.value = "left"
  setTimeout(() => {
    isFlipped.value = false
    currentCardIndex.value = (currentCardIndex.value + 1) % total
    slideDirection.value = null
    isAnimating.value = false
  }, 200)
}

function handlePrevCard() {
  if (!flashcardSet.value || isAnimating.value) return
  const total = flashcardSet.value.flashcards.length
  isAnimating.value = true
  slideDirection.value = "right"
  setTimeout(() => {
    isFlipped.value = false
    currentCardIndex.value = (currentCardIndex.value - 1 + total) % total
    slideDirection.value = null
    isAnimating.value = false
  }, 200)
}

/**
 * The React version bound this to a div with tabIndex, so the shortcuts only
 * worked once that div happened to hold focus. A window listener with the
 * standard typing guard is what the rest of the app does.
 */
function onKeydown(e: KeyboardEvent) {
  if (viewMode.value !== "study" || !flashcardSet.value) return

  const t = e.target as HTMLElement
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable) {
    return
  }

  switch (e.key) {
    case " ":
    case "Enter":
      e.preventDefault()
      isFlipped.value = !isFlipped.value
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
      viewMode.value = "input"
      break
  }
}

function downloadCSV() {
  if (!flashcardSet.value) return

  const quote = (s: string) => `"${s.replace(/"/g, '""')}"`
  const rows = flashcardSet.value.flashcards
    .map((c) => `${quote(c.front)},${quote(c.back)},${c.category ? quote(c.category) : '""'}`)
    .join("\n")

  const blob = new Blob([`Front,Back,Category\n${rows}`], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `${flashcardSet.value.title.replace(/[^a-zA-Z0-9一-鿿]/g, "_")}_flashcards.csv`
  link.click()
  URL.revokeObjectURL(url)
  toast.success("Downloaded CSV", { description: "Import to Anki or Quizlet" })
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("zh-TW", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

onMounted(() => {
  authed.value = isAuthenticated()
  if (authed.value) loadSavedSets()
  window.addEventListener("keydown", onKeydown)
})
onUnmounted(() => window.removeEventListener("keydown", onKeydown))
</script>

<template>
  <div class="flex flex-col gap-4 h-full">
    <!-- Input -->
    <div
      v-if="viewMode === 'input'"
      class="flex-1 flex flex-col items-center justify-center gap-6 py-8"
    >
      <div class="text-center space-y-2">
        <h2 class="text-2xl font-semibold">Turn your materials into flashcards</h2>
        <p class="text-muted-foreground">
          Upload or paste your study materials to generate flashcards
        </p>
      </div>

      <Button
        v-if="authed && savedSets.length > 0"
        variant="outline"
        class="mb-2"
        @click="viewMode = 'history'"
      >
        <Icon icon="lucide:history" class="mr-2 size-4" />
        View Saved Sets ({{ savedSets.length }})
      </Button>

      <div class="w-full max-w-xl px-4">
        <div class="mb-4">
          <label
            class="relative flex flex-col items-center justify-center gap-3 p-6 rounded-xl border-2 border-dashed hover:border-primary hover:bg-primary/5 cursor-pointer transition-colors group"
          >
            <Icon
              icon="lucide:upload"
              class="size-8 text-muted-foreground group-hover:text-primary transition-colors"
            />
            <div class="text-center">
              <p class="font-medium">Upload your notes</p>
              <p class="text-sm text-muted-foreground">TXT, MD, or PDF files (max 50MB)</p>
            </div>
            <input type="file" accept=".txt,.md,.pdf" class="hidden" @change="handleFileUpload" />
          </label>

          <div
            v-if="pdfFile"
            class="mt-3 flex items-center gap-2 p-3 rounded-lg bg-primary/10 border border-primary/20"
          >
            <Icon icon="lucide:file-text" class="size-5 text-primary" />
            <div class="flex-1 min-w-0">
              <p class="preserve-case text-sm font-medium truncate">{{ pdfFile.name }}</p>
              <p class="text-xs text-muted-foreground">PDF loaded</p>
            </div>
            <Button variant="ghost" size="icon" class="size-8 shrink-0" @click="pdfFile = null">
              <Icon icon="lucide:x" class="size-4" />
            </Button>
          </div>
        </div>

        <textarea
          v-if="!pdfFile"
          v-model="inputText"
          placeholder="Or type / paste your notes here..."
          class="preserve-case w-full min-h-[150px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none mb-4"
        />

        <div class="flex gap-3 mb-4">
          <div class="flex-1 space-y-1">
            <label class="text-xs font-medium text-muted-foreground">Cards</label>
            <Select
              :model-value="String(cardCount)"
              @update:model-value="cardCount = Number($event)"
            >
              <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="count in CARD_COUNT_OPTIONS" :key="count" :value="String(count)">
                  {{ count }} cards
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="flex-1 space-y-1">
            <label class="text-xs font-medium text-muted-foreground">Difficulty</label>
            <Select v-model="difficulty">
              <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="level in DIFFICULTY_LEVELS" :key="level.id" :value="level.id">
                  {{ level.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button
          class="w-full"
          size="lg"
          :disabled="isLoading || (!inputText.trim() && !pdfFile)"
          @click="generateFlashcards"
        >
          <template v-if="isLoading">
            <Spinner class="mr-2" />
            Generating...
          </template>
          <template v-else>
            <Icon icon="lucide:sparkles" class="mr-2 size-4" />
            Generate Flashcards
          </template>
        </Button>

        <p v-if="inputText.trim() && !pdfFile" class="text-xs text-muted-foreground text-center mt-2">
          {{ inputText.length }} characters
        </p>
      </div>
    </div>

    <!-- History -->
    <div v-else-if="viewMode === 'history'" class="flex-1 flex flex-col gap-4 p-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <Button variant="ghost" size="icon" @click="viewMode = 'input'">
            <Icon icon="lucide:arrow-left" class="size-5" />
          </Button>
          <h2 class="text-xl font-semibold">Saved Flashcard Sets</h2>
        </div>
        <Button variant="outline" size="sm" :disabled="isLoadingSets" @click="loadSavedSets">
          <Icon
            icon="lucide:refresh-cw"
            class="size-4 mr-2"
            :class="isLoadingSets ? 'animate-spin' : ''"
          />
          Refresh
        </Button>
      </div>

      <div v-if="isLoadingSets" class="flex-1 flex items-center justify-center">
        <Spinner class="size-8" />
      </div>

      <div
        v-else-if="savedSets.length === 0"
        class="flex-1 flex flex-col items-center justify-center gap-4 text-muted-foreground"
      >
        <Icon icon="lucide:folder-open" class="size-16 opacity-50" />
        <p>No saved flashcard sets yet</p>
        <Button variant="outline" @click="viewMode = 'input'">Create your first set</Button>
      </div>

      <div v-else class="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="set in savedSets"
          :key="set.id"
          class="group relative rounded-xl border bg-card p-4 hover:border-primary/50 hover:shadow-md transition-[border-color,box-shadow] cursor-pointer"
          @click="openFlashcardSet(set.id)"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex-1 min-w-0">
              <h3 class="preserve-case font-medium truncate">{{ set.title }}</h3>
              <div class="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                <span>{{ set.total_cards }} cards</span>
                <template v-if="set.difficulty">
                  <span>•</span>
                  <span>{{ set.difficulty }}</span>
                </template>
              </div>
              <p class="text-xs text-muted-foreground mt-2">{{ formatDate(set.created_at) }}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              class="size-8 opacity-0 group-hover:opacity-100 transition-opacity"
              @click.stop="openDeleteDialog(set.id)"
            >
              <Icon icon="lucide:trash-2" class="size-4 text-destructive" />
            </Button>
          </div>
          <div
            v-if="set.source_name"
            class="flex items-center gap-1 mt-2 text-xs text-muted-foreground"
          >
            <Icon
              :icon="set.source_type === 'pdf' ? 'lucide:file-text' : 'lucide:file'"
              class="size-3"
            />
            <span class="preserve-case truncate">{{ set.source_name }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Study -->
    <div v-else class="flex-1 flex flex-col items-center justify-center gap-6 p-4">
      <div class="flex items-center gap-4 text-sm text-muted-foreground">
        <span>Card {{ currentCardIndex + 1 }} of {{ flashcardSet?.totalCards }}</span>
        <span v-if="currentCard?.category" class="preserve-case px-2 py-0.5 rounded-full bg-muted">
          {{ currentCard.category }}
        </span>
      </div>

      <div
        class="relative w-full max-w-lg aspect-[3/2] cursor-pointer overflow-hidden"
        @click="!isAnimating && (isFlipped = !isFlipped)"
      >
        <div
          class="absolute inset-0 transition-[transform,opacity] duration-200 ease-out"
          :style="{ transform: slideTransform, opacity: slideDirection ? 0 : 1 }"
        >
          <div
            class="absolute inset-0 rounded-xl border-2 bg-card p-6 flex flex-col items-center justify-center text-center shadow-lg transition-[opacity,transform] duration-300"
            :style="{
              opacity: isFlipped ? 0 : 1,
              transform: isFlipped ? 'scale(0.95)' : 'scale(1)',
              pointerEvents: isFlipped ? 'none' : 'auto',
            }"
          >
            <Icon icon="lucide:help-circle" class="size-8 text-primary mb-4" />
            <p class="preserve-case text-lg font-medium">{{ currentCard?.front }}</p>
            <p class="mt-4 text-xs text-muted-foreground">Click to flip</p>
          </div>

          <div
            class="absolute inset-0 rounded-xl border-2 border-primary bg-primary/5 p-6 flex flex-col items-center justify-center text-center shadow-lg transition-[opacity,transform] duration-300"
            :style="{
              opacity: isFlipped ? 1 : 0,
              transform: isFlipped ? 'scale(1)' : 'scale(0.95)',
              pointerEvents: isFlipped ? 'auto' : 'none',
            }"
          >
            <Icon icon="lucide:lightbulb" class="size-8 text-primary mb-4" />
            <p class="preserve-case text-lg">{{ currentCard?.back }}</p>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <Button variant="outline" size="lg" @click="handlePrevCard">
          <Icon icon="lucide:chevron-left" class="size-5" />
        </Button>

        <div class="flex items-center gap-1">
          <Button variant="ghost" @click="viewMode = 'input'">
            <Icon icon="lucide:plus" class="mr-2 size-4" />
            New
          </Button>
          <Button
            v-if="authed && savedSets.length > 0"
            variant="ghost"
            @click="viewMode = 'history'"
          >
            <Icon icon="lucide:history" class="mr-2 size-4" />
            History
          </Button>
          <Button v-if="authed" variant="ghost" @click="saveCurrentSet">
            <Icon icon="lucide:save" class="mr-2 size-4" />
            Save
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Download CSV (Anki/Quizlet)"
            @click="downloadCSV"
          >
            <Icon icon="lucide:download" class="size-4" />
          </Button>
        </div>

        <Button variant="outline" size="lg" @click="handleNextCard">
          <Icon icon="lucide:chevron-right" class="size-5" />
        </Button>
      </div>

      <div class="text-xs text-muted-foreground text-center space-x-4">
        <span>Space: Flip</span>
        <span>←→: Navigate</span>
        <span>Esc: Exit</span>
      </div>
    </div>

    <!-- The React copy of this dialog was the only Chinese UI text in the app;
         CLAUDE.md requires English throughout. -->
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
            @click="confirmDeleteSet"
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
