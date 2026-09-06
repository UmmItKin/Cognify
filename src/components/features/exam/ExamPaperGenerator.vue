<script setup lang="ts">
import { onMounted, ref } from "vue"
import { toast } from "vue-sonner"
import { Icon } from "@iconify/vue"
import Button from "@/components/ui/Button.vue"
import Checkbox from "@/components/ui/Checkbox.vue"
import Label from "@/components/ui/Label.vue"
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
import GenerationProgressDialog from "./GenerationProgressDialog.vue"
import ExamQuestionPreview from "./ExamQuestionPreview.vue"
import { isAuthenticated } from "@/lib/api/auth"
import {
  getExamPapers,
  deleteExamPaper,
  type ExamPaperSet as SavedExamPaper,
} from "@/lib/api/exam-paper"
import { printExamPaper } from "@/lib/exam-print"
import { toPaperSet } from "@/lib/exam-types"
import {
  useExamGeneration,
  DIFFICULTY_LEVELS,
  QUESTION_COUNT_OPTIONS,
  TOTAL_MARKS_OPTIONS,
  QUESTION_TYPE_OPTIONS,
  MAX_PDF_BYTES,
  type QuestionTypeId,
} from "@/composables/use-exam-generation"

type ViewMode = "input" | "preview" | "history"

const inputText = ref("")
const mockPaperText = ref("")
const customFocusAreas = ref("")
const questionCount = ref(20)
const totalMarks = ref(100)
const difficulty = ref<string>("medium")
const selectedQuestionTypes = ref<QuestionTypeId[]>([])
const pdfFiles = ref<File[]>([])
const mockPdfFiles = ref<File[]>([])

const viewMode = ref<ViewMode>("input")
const showAnswers = ref(false)

const savedPapers = ref<SavedExamPaper[]>([])
const isLoadingPapers = ref(false)
const authed = ref(false)

const deleteDialogOpen = ref(false)
const paperToDelete = ref<SavedExamPaper | null>(null)

const gen = useExamGeneration()

async function loadSavedPapers() {
  if (!isAuthenticated()) return
  isLoadingPapers.value = true
  try {
    const response = await getExamPapers(50, 0)
    savedPapers.value = response.papers || []
  } catch (error) {
    console.error("Failed to load saved papers:", error)
  } finally {
    isLoadingPapers.value = false
  }
}

onMounted(() => {
  authed.value = isAuthenticated()
  if (authed.value) loadSavedPapers()
})

function openExamPaper(paperId: string) {
  window.location.href = `/exam-paper/${paperId}`
}

/**
 * The React version used a native `confirm()` here, with Chinese copy. CLAUDE.md
 * bans native dialogs and requires English UI, so this is an AlertDialog.
 */
function openDeleteDialog(paper: SavedExamPaper) {
  paperToDelete.value = paper
  deleteDialogOpen.value = true
}

async function confirmDeletePaper() {
  if (!paperToDelete.value) return
  try {
    await deleteExamPaper(paperToDelete.value.id)
    savedPapers.value = savedPapers.value.filter((p) => p.id !== paperToDelete.value!.id)
    toast.success("Exam paper deleted")
  } catch (error) {
    toast.error("Failed to delete", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  } finally {
    deleteDialogOpen.value = false
    paperToDelete.value = null
  }
}

/** Shared by both upload inputs; they differ only in where the result lands. */
function collectFiles(
  e: Event,
  onText: (text: string) => void,
  onPdfs: (files: File[]) => void,
  label: string
) {
  const input = e.target as HTMLInputElement
  const files = input.files
  if (!files || files.length === 0) return

  const first = files[0]
  if (first.type === "text/plain" || first.name.endsWith(".txt") || first.name.endsWith(".md")) {
    first.text().then((text) => {
      onText(text)
      onPdfs([])
      toast.success(`${label} loaded`)
    })
    input.value = ""
    return
  }

  const pdfs = Array.from(files).filter((f) => f.type === "application/pdf")
  if (pdfs.length === 0) {
    toast.error("Unsupported file type", { description: "Please upload PDF, TXT, or MD files" })
    input.value = ""
    return
  }
  if (pdfs.some((f) => f.size > MAX_PDF_BYTES)) {
    toast.error("PDF too large", { description: "Maximum file size is 50 MB per file" })
    input.value = ""
    return
  }

  // Deliberately not read here: PDFs are converted to base64 only on Generate,
  // so selecting a large file does not block the UI.
  onPdfs(pdfs)
  onText("")
  toast.success(`${pdfs.length} ${label} PDF file(s) selected`, {
    description: pdfs.map((f) => f.name).join(", "),
  })
  input.value = ""
}

const handleFileUpload = (e: Event) =>
  collectFiles(
    e,
    (t) => (inputText.value = t),
    (f) => (pdfFiles.value = f),
    "File"
  )

const handleMockPaperUpload = (e: Event) =>
  collectFiles(
    e,
    (t) => (mockPaperText.value = t),
    (f) => (mockPdfFiles.value = f),
    "Mock paper"
  )

function toggleQuestionType(id: QuestionTypeId, checked: boolean) {
  if (checked) {
    if (!selectedQuestionTypes.value.includes(id)) {
      selectedQuestionTypes.value = [...selectedQuestionTypes.value, id]
    }
  } else {
    selectedQuestionTypes.value = selectedQuestionTypes.value.filter((x) => x !== id)
  }
}

async function generate() {
  await gen.generate({
    inputText: inputText.value,
    mockPaperText: mockPaperText.value,
    customFocusAreas: customFocusAreas.value,
    pdfFiles: pdfFiles.value,
    mockPdfFiles: mockPdfFiles.value,
    questionCount: questionCount.value,
    totalMarks: totalMarks.value,
    difficulty: difficulty.value,
    selectedQuestionTypes: selectedQuestionTypes.value,
  })
  if (gen.examPaper.value) viewMode.value = "preview"
}

function downloadPDF(includeAnswers: boolean) {
  if (!gen.examPaper.value) return
  if (!printExamPaper(toPaperSet(gen.examPaper.value), includeAnswers)) {
    toast.error("Please allow popups to download PDF")
    return
  }
  toast.success("Print dialog opened", { description: "Save as PDF in print options" })
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("zh-TW", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}
</script>

<template>
  <div class="flex flex-col gap-4 h-full">
    <GenerationProgressDialog
      :open="gen.isLoading.value"
      :stage="gen.stage.value"
      :detail="gen.detail.value"
      :generated="gen.generatedQuestions.value"
      :target="gen.targetQuestions.value"
      :percent="gen.progressPercent.value"
      :elapsed-seconds="gen.elapsedSeconds.value"
      :started-at="gen.startedAt.value"
      :steps="gen.steps"
      :current-step-index="gen.currentStepIndex.value"
      :log="gen.log.value"
    />

    <!-- Input -->
    <div
      v-if="viewMode === 'input'"
      class="flex-1 flex flex-col items-center justify-center gap-6 py-8"
    >
      <div class="text-center space-y-2">
        <h2 class="text-2xl font-semibold">Generate Exam Papers</h2>
        <p class="text-muted-foreground">
          Upload your lecture notes or study materials to create a professional exam paper
        </p>
      </div>

      <Button
        v-if="authed && savedPapers.length > 0"
        variant="outline"
        class="mb-2"
        @click="viewMode = 'history'"
      >
        <Icon icon="lucide:history" class="mr-2 size-4" />
        View Saved Papers ({{ savedPapers.length }})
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
              <p class="text-sm text-muted-foreground">
                TXT, MD, or PDF files (max 50MB per file)
              </p>
              <p class="text-xs text-muted-foreground mt-1">Supports multiple PDF files</p>
            </div>
            <input
              type="file"
              accept=".txt,.md,.pdf"
              multiple
              class="hidden"
              @change="handleFileUpload"
            />
          </label>

          <div
            class="mt-3 flex items-start gap-2 p-3 rounded-lg bg-primary/10 border border-primary/20"
          >
            <Icon icon="lucide:lightbulb" class="size-4 text-primary shrink-0 mt-0.5" />
            <p class="text-xs text-primary">
              <strong>Tip:</strong> Merging multiple PDFs into one can help the AI analyze content
              more intelligently.
            </p>
          </div>

          <div v-if="pdfFiles.length > 0" class="mt-3 space-y-2">
            <div
              v-for="(pdf, index) in pdfFiles"
              :key="index"
              class="flex items-center gap-2 p-3 rounded-lg bg-primary/10 border border-primary/20"
            >
              <Icon icon="lucide:file-text" class="size-5 text-primary" />
              <div class="flex-1 min-w-0">
                <p class="preserve-case text-sm font-medium truncate">{{ pdf.name }}</p>
                <p class="text-xs text-muted-foreground">
                  PDF selected (will be processed on Generate)
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                class="size-8 shrink-0"
                @click="pdfFiles = pdfFiles.filter((_, i) => i !== index)"
              >
                <Icon icon="lucide:x" class="size-4" />
              </Button>
            </div>
          </div>
        </div>

        <div class="mb-4">
          <label
            class="relative flex flex-col items-center justify-center gap-3 p-5 rounded-xl border-2 border-dashed hover:border-primary hover:bg-primary/5 cursor-pointer transition-colors group"
          >
            <Icon
              icon="lucide:files"
              class="size-7 text-muted-foreground group-hover:text-primary transition-colors"
            />
            <div class="text-center">
              <p class="font-medium">Upload mock paper (optional)</p>
              <p class="text-sm text-muted-foreground">
                PDF, TXT, or MD files (max 50MB per file)
              </p>
              <p class="text-xs text-muted-foreground mt-1">
                Used as a format reference only (not copied)
              </p>
            </div>
            <input
              type="file"
              accept=".txt,.md,.pdf"
              multiple
              class="hidden"
              @change="handleMockPaperUpload"
            />
          </label>

          <div v-if="mockPdfFiles.length > 0" class="mt-3 space-y-2">
            <div
              v-for="(pdf, index) in mockPdfFiles"
              :key="index"
              class="flex items-center gap-2 p-3 rounded-lg bg-muted/40 border border-muted"
            >
              <Icon icon="lucide:file-text" class="size-5 text-muted-foreground" />
              <div class="flex-1 min-w-0">
                <p class="preserve-case text-sm font-medium truncate">{{ pdf.name }}</p>
                <p class="text-xs text-muted-foreground">
                  Mock PDF selected (processed on Generate)
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                class="size-8 shrink-0"
                @click="mockPdfFiles = mockPdfFiles.filter((_, i) => i !== index)"
              >
                <Icon icon="lucide:x" class="size-4" />
              </Button>
            </div>
          </div>

          <textarea
            v-if="mockPdfFiles.length === 0"
            v-model="mockPaperText"
            placeholder="Or paste a mock paper here (optional)..."
            class="preserve-case w-full min-h-[110px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none mt-3"
          />
        </div>

        <textarea
          v-if="pdfFiles.length === 0"
          v-model="inputText"
          placeholder="Or type / paste your notes here..."
          class="preserve-case w-full min-h-[150px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none mb-4"
        />

        <div class="mb-4">
          <label class="text-xs font-medium text-muted-foreground mb-1 block">
            Custom Focus Areas (Optional)
          </label>
          <p class="text-xs text-muted-foreground mb-2">
            Priority: Mock paper (if provided) &gt; Focus areas &gt; Lecture notes. Focus areas are
            applied on top of the mock paper template.
          </p>
          <textarea
            v-model="customFocusAreas"
            placeholder="e.g., Shell Programming: writing scripts in different styles, reading scripts, modifying scripts, writing output, debugging, Vi editor usage..."
            class="preserve-case w-full min-h-[80px] rounded-xl border-2 bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
          />
        </div>

        <div class="mb-4">
          <label class="text-xs font-medium text-muted-foreground mb-1 block">Question Types</label>
          <p class="text-xs text-muted-foreground mb-3">
            If none selected, uses the default mix. If selected, only the checked types will be
            generated.
          </p>

          <div class="grid grid-cols-2 gap-2">
            <div v-for="t in QUESTION_TYPE_OPTIONS" :key="t.id" class="flex items-center gap-2">
              <Checkbox
                :id="`qt-${t.id}`"
                :model-value="selectedQuestionTypes.includes(t.id)"
                @update:model-value="toggleQuestionType(t.id, $event === true)"
              />
              <Label :for="`qt-${t.id}`" class="text-sm">{{ t.label }}</Label>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-3 mb-4">
          <div class="space-y-1">
            <label class="text-xs font-medium text-muted-foreground">Questions</label>
            <Select
              :model-value="String(questionCount)"
              @update:model-value="questionCount = Number($event)"
            >
              <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="c in QUESTION_COUNT_OPTIONS" :key="c" :value="String(c)">
                  {{ c }} questions
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="space-y-1">
            <label class="text-xs font-medium text-muted-foreground">Total Marks</label>
            <Select
              :model-value="String(totalMarks)"
              @update:model-value="totalMarks = Number($event)"
            >
              <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="m in TOTAL_MARKS_OPTIONS" :key="m" :value="String(m)">
                  {{ m }} marks
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="space-y-1">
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
          :disabled="gen.isLoading.value || (!inputText.trim() && pdfFiles.length === 0)"
          @click="generate"
        >
          <template v-if="gen.isLoading.value">
            <Spinner class="mr-2" />
            Generating Exam Paper...
          </template>
          <template v-else>
            <Icon icon="lucide:file-question" class="mr-2 size-4" />
            Generate Exam Paper
          </template>
        </Button>

        <p
          v-if="inputText.trim() && pdfFiles.length === 0"
          class="text-xs text-muted-foreground text-center mt-2"
        >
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
          <h2 class="text-xl font-semibold">Saved Exam Papers</h2>
          <p class="text-sm text-muted-foreground">
            Manage your previously generated exam papers
          </p>
        </div>
        <Button variant="outline" size="sm" :disabled="isLoadingPapers" @click="loadSavedPapers">
          <Icon
            icon="lucide:refresh-cw"
            class="size-4 mr-2"
            :class="isLoadingPapers ? 'animate-spin' : ''"
          />
          Refresh
        </Button>
      </div>

      <div v-if="isLoadingPapers" class="flex-1 flex items-center justify-center">
        <Spinner class="size-8" />
      </div>

      <div
        v-else-if="savedPapers.length === 0"
        class="flex-1 flex flex-col items-center justify-center gap-4 text-muted-foreground"
      >
        <Icon icon="lucide:folder-open" class="size-16 opacity-50" />
        <p>No saved exam papers yet</p>
        <Button variant="outline" @click="viewMode = 'input'">Create your first exam paper</Button>
      </div>

      <div v-else class="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="paper in savedPapers"
          :key="paper.id"
          class="group relative rounded-xl border bg-card p-4 hover:border-primary/50 hover:shadow-md transition-[border-color,box-shadow] cursor-pointer"
          @click="openExamPaper(paper.id)"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex-1 min-w-0">
              <h3 class="preserve-case font-medium truncate">{{ paper.title }}</h3>
              <div class="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                <span>{{ paper.total_questions }} questions</span>
                <span>•</span>
                <span>{{ paper.total_marks }} marks</span>
                <template v-if="paper.difficulty">
                  <span>•</span>
                  <span>{{ paper.difficulty }}</span>
                </template>
              </div>
              <p class="text-xs text-muted-foreground mt-2">{{ formatDate(paper.created_at) }}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              class="size-8 opacity-0 group-hover:opacity-100 transition-opacity"
              @click.stop="openDeleteDialog(paper)"
            >
              <Icon icon="lucide:trash-2" class="size-4 text-destructive" />
            </Button>
          </div>
          <div
            v-if="paper.source_name"
            class="flex items-center gap-1 mt-2 text-xs text-muted-foreground"
          >
            <Icon
              :icon="paper.source_type === 'pdf' ? 'lucide:file-text' : 'lucide:file'"
              class="size-3"
            />
            <span class="preserve-case truncate">{{ paper.source_name }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Preview -->
    <div v-else-if="gen.examPaper.value" class="flex-1 flex flex-col gap-4">
      <div class="flex items-center justify-between border-b pb-4">
        <div class="flex items-center gap-3">
          <Button variant="ghost" size="icon" @click="viewMode = 'input'">
            <Icon icon="lucide:arrow-left" class="size-5" />
          </Button>
          <div>
            <h2 class="preserve-case text-xl font-semibold">{{ gen.examPaper.value.title }}</h2>
            <p class="text-sm text-muted-foreground">
              {{ gen.examPaper.value.duration }} • {{ gen.examPaper.value.totalMarks }} marks
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <Button
            :variant="showAnswers ? 'default' : 'outline'"
            size="sm"
            @click="showAnswers = !showAnswers"
          >
            <Icon :icon="showAnswers ? 'lucide:eye-off' : 'lucide:eye'" class="mr-2 size-4" />
            {{ showAnswers ? "Hide Answers" : "Show Answers" }}
          </Button>
          <Button variant="outline" size="sm" @click="downloadPDF(false)">
            <Icon icon="lucide:file-text" class="mr-2 size-4" />
            Student PDF
          </Button>
          <Button variant="outline" size="sm" @click="downloadPDF(true)">
            <Icon icon="lucide:file-check" class="mr-2 size-4" />
            Answer Key
          </Button>
          <Button
            v-if="authed && savedPapers.length > 0"
            variant="outline"
            size="sm"
            @click="viewMode = 'history'"
          >
            <Icon icon="lucide:history" class="mr-2 size-4" />
            History
          </Button>
          <Button variant="outline" size="sm" @click="viewMode = 'input'">
            <Icon icon="lucide:plus" class="mr-2 size-4" />
            New
          </Button>
        </div>
      </div>

      <div
        v-if="gen.examPaper.value.instructions?.length"
        class="p-4 rounded-lg bg-muted/50 border"
      >
        <h3 class="font-medium mb-2">Instructions:</h3>
        <ul class="preserve-case list-disc list-inside text-sm text-muted-foreground space-y-1">
          <li v-for="(inst, i) in gen.examPaper.value.instructions" :key="i">{{ inst }}</li>
        </ul>
      </div>

      <div class="flex-1 overflow-y-auto space-y-6 pb-8">
        <div
          v-for="section in gen.examPaper.value.sections"
          :key="section.id"
          class="rounded-xl border bg-card"
        >
          <div class="p-4 border-b bg-muted/30">
            <h3 class="preserve-case font-semibold">{{ section.title }}</h3>
            <p v-if="section.description" class="preserve-case text-sm text-muted-foreground mt-1">
              {{ section.description }}
            </p>
            <p class="text-xs text-muted-foreground mt-1">
              {{ section.questions.length }} questions • {{ section.marksPerQuestion }} marks each
            </p>
          </div>
          <div class="p-4">
            <ExamQuestionPreview
              v-for="(question, idx) in section.questions"
              :key="question.id"
              :question="question"
              :index="idx"
              :section-marks="section.marksPerQuestion"
              :show-answers="showAnswers"
            />
          </div>
        </div>
      </div>
    </div>

    <AlertDialog v-model:open="deleteDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Exam Paper</AlertDialogTitle>
          <AlertDialogDescription>
            <span class="preserve-case">
              Are you sure you want to delete "{{ paperToDelete?.title }}"? This action cannot be
              undone.
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="confirmDeletePaper"
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
