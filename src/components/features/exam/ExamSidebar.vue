<script setup lang="ts">
import { computed } from "vue"
import type { ExamPaperSet } from "@/lib/api/exam-paper"
import type { UserAnswer } from "@/composables/use-exam-session"

const props = defineProps<{
  paper: ExamPaperSet
  open: boolean
  currentIndex: number
  userAnswers: Record<string, UserAnswer>
  stats: {
    answered: number
    correct: number
    wrong: number
    totalQuestions: number
  }
}>()

const emit = defineEmits<{ goTo: [index: number] }>()

/**
 * The question buttons need a running index across sections. The React version
 * mutated a counter mid-render inside the map, which only worked by accident of
 * render order; this precomputes it instead.
 */
const sectionsWithIndices = computed(() => {
  let counter = 0
  return (props.paper.sections ?? []).map((section) => ({
    id: section.id,
    title: section.title,
    questions: (section.questions ?? []).map((question) => ({
      question,
      index: counter++,
    })),
  }))
})

function buttonClass(questionId: string, index: number) {
  const answer = props.userAnswers[questionId]
  const isActive = props.currentIndex === index
  const isCorrect = answer?.isCorrect === true
  const isWrong = answer?.isCorrect === false
  const isAnswered = answer?.answer != null

  return [
    "w-9 h-9 rounded-lg text-xs font-medium transition-[background-color,box-shadow]",
    isActive ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : "",
    isCorrect ? "bg-success/20 text-success" : "",
    isWrong ? "bg-danger/20 text-danger" : "",
    !isAnswered && !isActive ? "bg-muted hover:bg-muted/80" : "",
    isAnswered && !isCorrect && !isWrong ? "bg-primary text-primary-foreground" : "",
  ]
}

const scorePercent = computed(() =>
  props.stats.answered > 0 ? Math.round((props.stats.correct / props.stats.answered) * 100) : 0
)
</script>

<template>
  <div
    class="border-r bg-card shrink-0 overflow-hidden transition-[width,opacity,filter] duration-300 ease-out"
    :class="open ? 'w-80 opacity-100 blur-none' : 'w-0 opacity-0 blur-lg'"
  >
    <div class="p-4 border-b">
      <h3 class="font-semibold">Questions</h3>
      <p class="text-xs text-muted-foreground mt-1">Jump to any question</p>
    </div>

    <div class="p-4 space-y-4 overflow-y-auto">
      <div v-for="section in sectionsWithIndices" :key="section.id" class="space-y-2">
        <div class="flex items-center justify-between">
          <p class="preserve-case text-sm font-medium">{{ section.title }}</p>
          <span class="text-xs text-muted-foreground">{{ section.questions.length }}</span>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="item in section.questions"
            :key="item.question.id"
            :class="buttonClass(item.question.id, item.index)"
            @click="emit('goTo', item.index)"
          >
            {{ item.index + 1 }}
          </button>
        </div>
      </div>

      <div class="pt-4 border-t">
        <div class="text-sm space-y-2">
          <div class="flex justify-between">
            <span class="text-muted-foreground">Progress</span>
            <span>{{ stats.answered }}/{{ stats.totalQuestions }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-muted-foreground">Correct</span>
            <span class="text-success">{{ stats.correct }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-muted-foreground">Incorrect</span>
            <span class="text-danger">{{ stats.wrong }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-muted-foreground">Missing</span>
            <span class="text-muted-foreground">
              {{ stats.totalQuestions - stats.answered }}
            </span>
          </div>
          <div v-if="stats.answered > 0" class="flex justify-between">
            <span class="text-muted-foreground">Score</span>
            <span :class="scorePercent >= 70 ? 'text-success' : 'text-warning'">
              {{ scorePercent }}%
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
