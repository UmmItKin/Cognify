<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { toast } from "vue-sonner"
import { Icon } from "@iconify/vue"
import { GoogleGenAI } from "@google/genai"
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
import ExamSidebar from "./ExamSidebar.vue"
import ExamStatsView from "./ExamStatsView.vue"
import {
  createExamPaper,
  getExamPaper,
  getExamPapers,
  type ExamPaperSet,
  type ExamQuestion,
} from "@/lib/api/exam-paper"
import { getGeminiKey, getGeminiExamModel } from "@/lib/api/settings"
import { examStatsApi } from "@/lib/api/exam-stats"
import { normalizeMcqOptions } from "@/lib/exam-mcq"
import { printExamPaper } from "@/lib/exam-print"
import { useExamSession } from "@/composables/use-exam-session"

interface SupplementaryQuestion {
  type: string
  question: string
  options?: string[]
  answer: string
  explanation?: string
  hint?: string
  key_points?: string[]
}

const props = defineProps<{ id: string }>()

const paper = ref<ExamPaperSet | null>(null)
const isLoading = ref(true)
const viewMode = ref<"practice" | "stats">("practice")
const statsSaved = ref(false)

const isGeneratingSupplementary = ref(false)
const lastSupplementaryPaperId = ref<string | null>(null)
const lastSupplementaryPaperTitle = ref<string | null>(null)
const supplementaryDialogOpen = ref(false)

const showSidebar = ref(true)
const currentQuestionIndex = ref(0)
const showHint = ref(false)
const isGrading = ref(false)

const touchStartX = ref(0)
const touchEndX = ref(0)

const session = useExamSession(() => paper.value)
const { userAnswers, textInputs, allQuestions, stats } = session

const totalQuestions = computed(() => allQuestions.value.length)
const currentQ = computed(() => allQuestions.value[currentQuestionIndex.value])
const q = computed(() => currentQ.value?.question)
const answerState = computed(() =>
  currentQ.value ? userAnswers.value[currentQ.value.question.id] : undefined
)

const mcqOptions = computed(() =>
  q.value?.type === "multiple-choice" ? normalizeMcqOptions(q.value.options) : []
)

function goBackToList() {
  window.location.href = "/exam-paper"
}

async function loadPaper() {
  if (!props.id) {
    goBackToList()
    return
  }

  isLoading.value = true
  paper.value = null
  viewMode.value = "practice"
  currentQuestionIndex.value = 0
  showHint.value = false
  statsSaved.value = false
  lastSupplementaryPaperId.value = null
  lastSupplementaryPaperTitle.value = null
  session.reset()

  try {
    paper.value = await getExamPaper(props.id)
  } catch (error) {
    toast.error("Failed to load exam paper", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
    goBackToList()
  } finally {
    isLoading.value = false
  }
}

function goToNext() {
  if (currentQuestionIndex.value < totalQuestions.value - 1) {
    currentQuestionIndex.value++
    showHint.value = false
  }
}

function goToPrevious() {
  if (currentQuestionIndex.value > 0) {
    currentQuestionIndex.value--
    showHint.value = false
  }
}

function goToQuestion(index: number) {
  currentQuestionIndex.value = index
  showHint.value = false
}

function onKeydown(e: KeyboardEvent) {
  const target = e.target as HTMLElement
  if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
    return
  }
  if (e.key === "ArrowLeft") goToPrevious()
  else if (e.key === "ArrowRight") goToNext()
  else if (e.key === "h" || e.key === "H") showHint.value = !showHint.value
}

function onTouchStart(e: TouchEvent) {
  touchStartX.value = e.touches[0].clientX
}
function onTouchMove(e: TouchEvent) {
  touchEndX.value = e.touches[0].clientX
}
function onTouchEnd() {
  const diff = touchStartX.value - touchEndX.value
  if (Math.abs(diff) > 50) {
    if (diff > 0) goToNext()
    else goToPrevious()
  }
}

function optionClass(opt: string) {
  const letter = opt.charAt(0)
  const isSelected = answerState.value?.answer === letter
  const isCorrect = q.value!.answer === letter || opt.startsWith(q.value!.answer)
  const hasAnswered = answerState.value?.answer != null

  const base = "p-4 rounded-xl border-2 cursor-pointer transition-[background-color,border-color] "
  if (!hasAnswered) return `${base}bg-muted/50 border-muted hover:border-primary hover:bg-primary/10`
  if (isCorrect) return `${base}bg-success/20 border-success`
  if (isSelected) return `${base}bg-danger/20 border-danger`
  return `${base}bg-muted/30 border-muted opacity-50`
}

function tfClass(option: string) {
  const isSelected = answerState.value?.answer === option
  const isCorrect = q.value!.answer.toLowerCase() === option
  const hasAnswered = answerState.value?.answer != null

  const base =
    "p-4 rounded-xl border-2 cursor-pointer transition-[background-color,border-color] text-center font-medium "
  if (!hasAnswered) return `${base}bg-muted/50 border-muted hover:border-primary hover:bg-primary/10`
  if (isCorrect) return `${base}bg-success/20 border-success`
  if (isSelected) return `${base}bg-danger/20 border-danger`
  return `${base}bg-muted/30 border-muted opacity-50`
}

function isOptionCorrect(opt: string) {
  return q.value!.answer === opt.charAt(0) || opt.startsWith(q.value!.answer)
}

async function handleAIGrade(question: ExamQuestion) {
  const userText = textInputs.value[question.id]?.trim()
  if (!userText) {
    toast.error("Please enter your answer first")
    return
  }

  isGrading.value = true
  try {
    const apiKey = await getGeminiKey()
    if (!apiKey) throw new Error("Gemini API key not configured. Please contact admin.")

    const modelName = await getGeminiExamModel()
    const ai = new GoogleGenAI({ apiKey })

    const keyPointsSection = question.key_points?.length
      ? `\nKey Points (for reference): ${question.key_points.join("; ")}`
      : ""

    // Numeric bands are load-bearing: vague grading instructions score correct
    // answers around 50/100.
    const prompt = `You are a strict exam grader. Your task is to evaluate whether the student's answer correctly addresses the question.

## CRITICAL RULES:
- If the student's answer is gibberish, random symbols (???, ::: etc), or completely off-topic = 0 points
- If the answer shows NO attempt to answer the question = 0 points
- Only give points (1-100) if the student genuinely tried to answer and shows some understanding

## Grading Scale:
0-19: Wrong/irrelevant/gibberish/no attempt
20-49: Attempted but severely lacking, misses most concepts
50-69: Covers some key concepts but incomplete
70-89: Covers most key concepts
90-100: Matches or very closely matches model answer

## Question:
${question.question}

## Model Answer:
${question.answer}${keyPointsSection}

## Student's Answer:
${userText}

## Your Task:
1. First, determine if this is a genuine attempt to answer the question
2. If gibberish/random symbols/completely off-topic = 0 points
3. Otherwise, compare against model answer focusing on KEY CONCEPTS

Respond ONLY with JSON (no markdown):
{"score": <0-100>, "feedback": "<1-2 sentence feedback>"}`

    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: { temperature: 0.2 },
    })

    const content = (response.text || "").replace(/```json\s*/g, "").replace(/```\s*/g, "").trim()
    const jsonMatch = content.match(/\{[\s\S]*?\}/)
    if (!jsonMatch) throw new Error("AI response format error. Please try again.")

    const parsed = JSON.parse(jsonMatch[0])
    const score = Math.min(100, Math.max(0, Number(parsed.score) || 0))
    session.setGrade(question.id, userText, score, parsed.feedback || "No feedback provided")
    toast.success(`Score: ${score}/100`)
  } catch (error) {
    console.error("AI Grading Error:", error)
    toast.error("Failed to grade answer", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  } finally {
    isGrading.value = false
  }
}

function downloadPDF(includeAnswers: boolean) {
  if (!paper.value) return
  if (!printExamPaper(paper.value, includeAnswers)) {
    toast.error("Please allow popups to download PDF")
    return
  }
  toast.success("Print dialog opened")
}

/** Strips stacked "Re1: " / "Re2 (Weakness Practice): " prefixes. */
function stripRePrefix(title: string) {
  let t = title.trim()
  for (let i = 0; i < 5; i++) {
    const next = t
      .replace(/^Re\d+\s*\(Weakness Practice\)\s*:\s*/i, "")
      .replace(/^Weakness Practice\s*\(Re\d+\)\s*:\s*/i, "")
      .replace(/^Re\d+\s*:\s*/i, "")
      .trim()
    if (next === t) break
    t = next
  }
  return t
}

async function handleGenerateSupplementary() {
  if (!paper.value || !props.id) return

  const wrongQuestions = stats.value.byQuestion.filter((x) => x.wrong)
  if (wrongQuestions.length === 0) {
    toast.error("No wrong questions", {
      description: "Answer at least one question incorrectly to generate practice questions.",
    })
    return
  }

  const rootPaperId =
    paper.value.source_type === "supplementary" && paper.value.source_name
      ? paper.value.source_name
      : props.id
  const baseTitle = stripRePrefix(paper.value.title)

  isGeneratingSupplementary.value = true
  try {
    const apiKey = await getGeminiKey()
    if (!apiKey) throw new Error("Gemini API key not configured. Please contact admin.")

    const modelName = await getGeminiExamModel()
    const ai = new GoogleGenAI({ apiKey })

    const targetCount = Math.min(10, Math.max(5, wrongQuestions.length))

    const sourceText = wrongQuestions
      .map((item, idx) => {
        const question = item.question
        return [
          `# Wrong Question ${idx + 1}`,
          `TYPE: ${question.type}`,
          `QUESTION: ${question.question}`,
          question.options?.length ? `OPTIONS: ${question.options.join(" | ")}` : "",
          `MODEL_ANSWER: ${question.answer}`,
          question.explanation ? `EXPLANATION: ${question.explanation}` : "",
          question.key_points?.length ? `KEY_POINTS: ${question.key_points.join("; ")}` : "",
          question.hint ? `HINT: ${question.hint}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      })
      .join("\n\n")

    const prompt = `You are an exam practice question generator.

Task: Based on the WRONG questions below, generate EXACTLY ${targetCount} supplementary practice questions that target the same concepts and common mistakes.

Requirements:
1. Output ONLY valid JSON. No markdown. No code fences.
2. Return an object with this shape:
   {"title": string, "questions": [{"type": string, "question": string, "options"?: string[], "answer": string, "explanation"?: string, "hint"?: string, "key_points"?: string[]}]}
3. Use these types only: "multiple-choice", "true-false", "fill-blank", "short-answer", "essay".
4. If type is "multiple-choice", include "options" as an array of 4 strings. Each option MUST start with "A. ", "B. ", "C. ", "D. ".
5. For "true-false", answer must be "true" or "false".
6. Keep questions self-contained.

WRONG QUESTIONS SOURCE:\n${sourceText}`

    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: { temperature: 0.6 },
    })

    const content = (response.text || "").replace(/```json\s*/g, "").replace(/```\s*/g, "").trim()
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (!jsonMatch) throw new Error("AI response format error. Please try again.")

    const parsed = JSON.parse(jsonMatch[0]) as {
      title: string
      questions: SupplementaryQuestion[]
    }
    const questions = Array.isArray(parsed.questions) ? parsed.questions : []
    if (!parsed.title || questions.length === 0) {
      throw new Error("AI returned empty practice questions. Please try again.")
    }

    let existingCount = 0
    try {
      const list = await getExamPapers(200, 0)
      existingCount = (list.papers || []).filter(
        (p) => p.source_type === "supplementary" && p.source_name === rootPaperId
      ).length
    } catch {
      // Non-fatal: fall back to Re1 if listing fails.
    }

    const normalizedQuestions = questions.slice(0, targetCount).map((item) => ({
      type: String(item.type || "short-answer"),
      question: String(item.question || ""),
      options:
        String(item.type || "").toLowerCase() === "multiple-choice"
          ? normalizeMcqOptions(Array.isArray(item.options) ? item.options.map(String) : undefined)
          : Array.isArray(item.options)
            ? item.options.map(String)
            : undefined,
      answer: String(item.answer || ""),
      explanation: item.explanation ? String(item.explanation) : undefined,
      hint: item.hint ? String(item.hint) : undefined,
      key_points: Array.isArray(item.key_points) ? item.key_points.map(String) : undefined,
    }))

    const created = await createExamPaper({
      title: `Re${existingCount + 1} (Weakness Practice): ${baseTitle}`,
      subject: paper.value.subject,
      duration: paper.value.duration,
      total_marks: normalizedQuestions.length,
      difficulty: paper.value.difficulty,
      source_type: "supplementary",
      source_name: rootPaperId,
      sections: [
        {
          title: String(parsed.title || "Supplementary Practice"),
          description: "Generated from wrong questions",
          marks_per_question: 1,
          questions: normalizedQuestions,
        },
      ],
    })

    lastSupplementaryPaperId.value = created.id
    lastSupplementaryPaperTitle.value = created.title
    toast.success("Practice set created")
    supplementaryDialogOpen.value = true
  } catch (error) {
    console.error("Failed to generate supplementary questions:", error)
    toast.error("Failed to generate practice questions", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  } finally {
    isGeneratingSupplementary.value = false
  }
}

async function saveStats() {
  if (viewMode.value !== "stats" || statsSaved.value || !paper.value || !props.id) return
  // Logged-out users get a 401 here; skip rather than retrying.
  if (!localStorage.getItem("auth-token")) return

  try {
    const s = stats.value
    await examStatsApi.saveStats({
      paper_id: props.id,
      total_questions: s.totalQuestions,
      answered: s.answered,
      correct: s.correct,
      wrong: s.wrong,
      total_marks: s.totalMarks,
      earned_marks: s.earnedMarks,
      percentage: s.totalMarks > 0 ? Math.round((s.earnedMarks / s.totalMarks) * 100) : 0,
      questions: s.byQuestion.map((x) => ({
        question_id: x.question.id,
        question_number: x.number,
        section_title: x.sectionTitle,
        is_answered: x.answered,
        is_correct: x.correct ? true : x.wrong ? false : null,
        ai_score: x.aiScore ?? null,
        marks: x.marks,
        earned_marks: x.earnedMarks,
      })),
    })
    statsSaved.value = true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    // A 401 is expected when signed out; mark saved so we stop retrying.
    if (
      message.toLowerCase().includes("not authenticated") ||
      message.toLowerCase().includes("unauthorized")
    ) {
      statsSaved.value = true
      return
    }
    console.error("Failed to save exam stats:", error)
  }
}

watch(viewMode, (mode) => {
  if (mode === "stats") saveStats()
})

function toggleHint() {
  if (q.value?.hint) showHint.value = !showHint.value
  else toast.info("No hint available for this question")
}

function openSupplementary() {
  if (lastSupplementaryPaperId.value) {
    window.location.href = `/exam-paper/${lastSupplementaryPaperId.value}`
  }
}

onMounted(() => {
  loadPaper()
  window.addEventListener("keydown", onKeydown)
})
onUnmounted(() => window.removeEventListener("keydown", onKeydown))
</script>

<template>
  <div v-if="isLoading" class="flex items-center justify-center h-[70vh]">
    <Spinner class="size-6" />
  </div>

  <div v-else-if="paper && currentQ && q" class="flex h-full">
    <ExamSidebar
      :paper="paper"
      :open="showSidebar"
      :current-index="currentQuestionIndex"
      :user-answers="userAnswers"
      :stats="stats"
      @go-to="goToQuestion"
    />

    <ExamStatsView
      v-if="viewMode === 'stats'"
      :stats="stats"
      :is-generating="isGeneratingSupplementary"
      :last-paper-id="lastSupplementaryPaperId"
      :last-paper-title="lastSupplementaryPaperTitle"
      @back="viewMode = 'practice'"
      @generate="handleGenerateSupplementary"
      @open="openSupplementary"
      @new-exam="goBackToList"
    />

    <div v-else class="flex-1 flex flex-col min-w-0 max-w-3xl mx-auto">
      <div class="flex items-center justify-between py-4 px-4 border-b shrink-0">
        <div class="flex items-center gap-3">
          <Button variant="ghost" size="icon" @click="showSidebar = !showSidebar">
            <Icon
              :icon="showSidebar ? 'lucide:panel-left-close' : 'lucide:panel-left'"
              class="size-5"
            />
          </Button>
          <Button variant="ghost" size="icon" @click="goBackToList">
            <Icon icon="lucide:arrow-left" class="size-5" />
          </Button>
          <div>
            <h2 class="preserve-case text-lg font-semibold line-clamp-1">{{ paper.title }}</h2>
            <p class="text-xs text-muted-foreground">
              {{ stats.correct }}/{{ stats.answered }} correct • {{ totalQuestions }} questions
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <Button variant="outline" size="sm" title="Student PDF" @click="downloadPDF(false)">
            <Icon icon="lucide:file-text" class="size-4" />
          </Button>
          <Button variant="outline" size="sm" title="Answer Key" @click="downloadPDF(true)">
            <Icon icon="lucide:file-check" class="size-4" />
          </Button>
          <Button variant="default" size="sm" class="ml-auto" @click="viewMode = 'stats'">
            <Icon icon="lucide:bar-chart-3" class="mr-2 size-4" />
            View Stats
          </Button>
        </div>
      </div>

      <div
        class="flex-1 flex flex-col overflow-hidden py-6 px-4"
        @touchstart="onTouchStart"
        @touchmove="onTouchMove"
        @touchend="onTouchEnd"
      >
        <div class="text-center text-sm text-muted-foreground mb-4">
          {{ currentQuestionIndex + 1 }} / {{ totalQuestions }}
        </div>

        <div class="flex-1 overflow-y-auto">
          <div class="rounded-2xl border bg-card p-6 space-y-6">
            <p class="preserve-case text-lg font-medium leading-relaxed">{{ q.question }}</p>

            <!-- MCQ -->
            <div v-if="q.type === 'multiple-choice' && mcqOptions.length" class="space-y-3">
              <div
                v-for="(opt, i) in mcqOptions"
                :key="i"
                :class="optionClass(opt)"
                @click="
                  answerState?.answer == null && session.selectAnswer(q.id, opt.charAt(0), q.answer)
                "
              >
                <div class="flex items-start gap-3">
                  <span
                    class="shrink-0 w-7 h-7 rounded-full bg-background border flex items-center justify-center text-sm font-medium"
                  >
                    {{ opt.charAt(0) }}
                  </span>
                  <span class="preserve-case flex-1 pt-0.5">{{ opt.substring(3) }}</span>
                  <Icon
                    v-if="answerState?.answer != null && isOptionCorrect(opt)"
                    icon="lucide:check-circle"
                    class="size-5 text-success shrink-0"
                  />
                  <Icon
                    v-else-if="answerState?.answer === opt.charAt(0)"
                    icon="lucide:x-circle"
                    class="size-5 text-danger shrink-0"
                  />
                </div>
              </div>
            </div>

            <!-- True/False -->
            <div v-else-if="q.type === 'true-false'" class="grid grid-cols-2 gap-4">
              <div
                v-for="option in ['true', 'false']"
                :key="option"
                :class="tfClass(option)"
                @click="answerState?.answer == null && session.selectAnswer(q.id, option, q.answer)"
              >
                {{ option === "true" ? "True" : "False" }}
                <Icon
                  v-if="answerState?.answer != null && q.answer.toLowerCase() === option"
                  icon="lucide:check-circle"
                  class="inline ml-2 size-5 text-success"
                />
                <Icon
                  v-else-if="answerState?.answer === option"
                  icon="lucide:x-circle"
                  class="inline ml-2 size-5 text-danger"
                />
              </div>
            </div>

            <!-- Text answer -->
            <div
              v-else-if="['fill-blank', 'short-answer', 'essay'].includes(q.type)"
              class="space-y-4"
            >
              <template v-if="answerState?.aiScore == null">
                <textarea
                  :value="textInputs[q.id] || ''"
                  :class="[
                    'preserve-case w-full p-4 rounded-xl border-2 border-muted bg-muted/30 resize-y focus:border-primary focus:outline-none transition-colors',
                    q.type === 'essay' ? 'min-h-[200px]' : 'min-h-[100px]',
                  ]"
                  :placeholder="
                    q.type === 'essay'
                      ? 'Type your answer here...'
                      : q.type === 'fill-blank'
                        ? 'Type the missing word(s)...'
                        : 'Type your short answer...'
                  "
                  :disabled="isGrading"
                  @input="
                    session.setTextAnswer(q.id, ($event.target as HTMLTextAreaElement).value)
                  "
                />

                <Button
                  class="w-full"
                  :disabled="isGrading || !textInputs[q.id]?.trim()"
                  @click="handleAIGrade(q)"
                >
                  <template v-if="isGrading">
                    <Spinner class="mr-2 size-4" />
                    AI Grading...
                  </template>
                  <template v-else>
                    <Icon icon="lucide:sparkles" class="mr-2 size-4" />
                    Submit for AI Grading
                  </template>
                </Button>
              </template>

              <div v-else class="space-y-4">
                <div
                  class="p-4 rounded-xl border-2"
                  :class="
                    answerState.aiScore >= 80
                      ? 'bg-success/20 border-success'
                      : answerState.aiScore >= 60
                        ? 'bg-warning/20 border-warning'
                        : 'bg-danger/20 border-danger'
                  "
                >
                  <div class="flex items-center justify-between mb-2">
                    <span class="font-medium">AI Score</span>
                    <span
                      class="text-2xl font-bold"
                      :class="
                        answerState.aiScore >= 80
                          ? 'text-success'
                          : answerState.aiScore >= 60
                            ? 'text-warning'
                            : 'text-danger'
                      "
                    >
                      {{ answerState.aiScore }}/100
                    </span>
                  </div>
                  <div class="w-full bg-muted rounded-full h-2">
                    <div
                      class="h-2 rounded-full transition-[width]"
                      :class="
                        answerState.aiScore >= 80
                          ? 'bg-success/40'
                          : answerState.aiScore >= 60
                            ? 'bg-warning/40'
                            : 'bg-danger/40'
                      "
                      :style="{ width: `${answerState.aiScore}%` }"
                    />
                  </div>
                </div>

                <div class="p-4 rounded-xl bg-muted/30 border border-muted">
                  <p class="text-xs text-muted-foreground font-medium mb-1">Your Answer:</p>
                  <pre
                    class="preserve-case text-sm whitespace-pre-wrap break-words max-h-64 overflow-auto"
                    >{{ answerState.answer }}</pre
                  >
                </div>

                <div
                  v-if="answerState.aiFeedback"
                  class="p-4 rounded-xl bg-primary/10 border border-primary/30"
                >
                  <div class="flex items-start gap-2">
                    <Icon icon="lucide:message-circle" class="size-5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <p class="font-medium text-primary text-sm">AI Feedback</p>
                      <pre
                        class="preserve-case text-sm mt-1 whitespace-pre-wrap break-words max-h-64 overflow-auto"
                        >{{ answerState.aiFeedback }}</pre
                      >
                    </div>
                  </div>
                </div>

                <div class="p-4 rounded-xl bg-success/10 border border-success/30">
                  <p class="font-medium text-success text-sm mb-2">Model Answer:</p>
                  <pre
                    class="preserve-case text-sm whitespace-pre-wrap break-words max-h-64 overflow-auto"
                    >{{ q.answer }}</pre
                  >
                  <div v-if="q.key_points?.length" class="mt-3 pt-2 border-t border-success/30">
                    <p class="text-xs text-muted-foreground font-medium">Key Points:</p>
                    <ul class="preserve-case text-sm list-disc list-inside mt-1">
                      <li v-for="(kp, i) in q.key_points" :key="i">{{ kp }}</li>
                    </ul>
                  </div>
                </div>

                <Button variant="outline" class="w-full" @click="session.clearAnswer(q.id)">
                  <Icon icon="lucide:refresh-cw" class="mr-2 size-4" />
                  Try Again
                </Button>
              </div>
            </div>

            <div
              v-if="
                answerState?.answer != null &&
                q.explanation &&
                ['multiple-choice', 'true-false'].includes(q.type)
              "
              class="p-4 rounded-xl bg-primary/10 border border-primary/30"
            >
              <div class="flex items-start gap-2">
                <Icon icon="lucide:lightbulb" class="size-5 text-primary shrink-0 mt-0.5" />
                <div>
                  <p class="font-medium text-primary text-sm">Explanation</p>
                  <p class="preserve-case text-sm mt-1">{{ q.explanation }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between pt-4 shrink-0">
          <Button
            variant="outline"
            size="sm"
            class="gap-2"
            :class="!q.hint ? 'opacity-50' : ''"
            @click="toggleHint"
          >
            <Icon
              :icon="showHint ? 'lucide:chevron-up' : 'lucide:chevron-down'"
              class="size-4"
            />
            Hint
          </Button>

          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              :disabled="currentQuestionIndex === 0"
              @click="goToPrevious"
            >
              Previous
            </Button>
            <Button
              size="sm"
              :disabled="currentQuestionIndex === totalQuestions - 1"
              @click="goToNext"
            >
              Next
            </Button>
          </div>
        </div>

        <div
          v-if="showHint && q.hint"
          class="mt-4 p-4 rounded-xl bg-warning/10 border border-warning/30"
        >
          <div class="flex items-start gap-2">
            <Icon icon="lucide:lightbulb" class="size-5 text-warning shrink-0 mt-0.5" />
            <p class="preserve-case text-sm">{{ q.hint }}</p>
          </div>
        </div>
      </div>
    </div>

    <AlertDialog v-model:open="supplementaryDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Open the new practice set?</AlertDialogTitle>
          <AlertDialogDescription>
            <span class="preserve-case">
              {{
                lastSupplementaryPaperTitle
                  ? `A new weakness practice paper was created: ${lastSupplementaryPaperTitle}`
                  : "A new weakness practice paper was created."
              }}
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not now</AlertDialogCancel>
          <AlertDialogAction @click="openSupplementary">Open</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
