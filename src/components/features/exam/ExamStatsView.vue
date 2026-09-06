<script setup lang="ts">
import { computed } from "vue"
import { Icon } from "@iconify/vue"
import Button from "@/components/ui/Button.vue"
import Spinner from "@/components/ui/Spinner.vue"

interface QuestionStat {
  number: number
  sectionTitle: string
  question: { question: string }
  answered: boolean
  correct: boolean
  wrong: boolean
  aiScore?: number | null
  marks: number
  earnedMarks: number
}

const props = defineProps<{
  stats: {
    totalQuestions: number
    answered: number
    correct: number
    wrong: number
    totalMarks: number
    earnedMarks: number
    byQuestion: QuestionStat[]
  }
  isGenerating: boolean
  lastPaperId: string | null
  lastPaperTitle: string | null
}>()

const emit = defineEmits<{
  back: []
  generate: []
  open: [id: string]
  newExam: []
}>()

const percent = computed(() =>
  props.stats.totalMarks > 0
    ? Math.round((props.stats.earnedMarks / props.stats.totalMarks) * 100)
    : 0
)

function aiScoreClass(score: number) {
  if (score >= 80) return "text-success"
  if (score >= 60) return "text-warning"
  return "text-danger"
}

function preview(text: string) {
  return text.length > 80 ? `${text.slice(0, 80)}...` : text
}
</script>

<template>
  <div class="flex-1 flex flex-col gap-4 p-4 overflow-y-auto">
    <div class="flex items-center justify-between border-b pb-4">
      <div class="flex items-center gap-3">
        <Button variant="ghost" size="icon" @click="emit('back')">
          <Icon icon="lucide:arrow-left" class="size-5" />
        </Button>
        <h2 class="text-2xl font-semibold">Performance Report</h2>
      </div>
    </div>

    <div class="grid grid-cols-4 gap-3">
      <div class="rounded-xl bg-card border p-4">
        <p class="text-xs text-muted-foreground mb-1">Score</p>
        <p class="text-2xl font-bold">{{ stats.earnedMarks }}/{{ stats.totalMarks }}</p>
        <p class="text-xs text-muted-foreground mt-1">{{ percent }}%</p>
      </div>
      <div class="rounded-xl bg-card border p-4">
        <p class="text-xs text-muted-foreground mb-1">Correct</p>
        <p class="text-2xl font-bold text-success">{{ stats.correct }}</p>
        <p class="text-xs text-muted-foreground mt-1">{{ stats.totalQuestions }} questions</p>
      </div>
      <div class="rounded-xl bg-card border p-4">
        <p class="text-xs text-muted-foreground mb-1">Wrong</p>
        <p class="text-2xl font-bold text-danger">{{ stats.wrong }}</p>
        <p class="text-xs text-muted-foreground mt-1">{{ stats.totalQuestions }} questions</p>
      </div>
      <div class="rounded-xl bg-card border p-4">
        <p class="text-xs text-muted-foreground mb-1">Unanswered</p>
        <p class="text-2xl font-bold text-muted-foreground">
          {{ stats.totalQuestions - stats.answered }}
        </p>
        <p class="text-xs text-muted-foreground mt-1">{{ stats.totalQuestions }} questions</p>
      </div>
    </div>

    <div class="rounded-xl bg-card border">
      <div class="p-4 border-b bg-muted/30">
        <h3 class="font-semibold">Question Breakdown</h3>
      </div>
      <div class="divide-y">
        <div v-for="q in stats.byQuestion" :key="q.number" class="p-4 space-y-2">
          <div class="flex items-start justify-between gap-3">
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium">
                <span class="text-muted-foreground">Q{{ q.number }}:</span>
                <span class="preserve-case">{{ preview(q.question.question) }}</span>
              </p>
              <p class="preserve-case text-xs text-muted-foreground mt-1">{{ q.sectionTitle }}</p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <Icon v-if="q.correct" icon="lucide:check-circle" class="size-5 text-success" />
              <Icon v-else-if="q.wrong" icon="lucide:x-circle" class="size-5 text-danger" />
              <Icon v-else icon="lucide:circle" class="size-5 text-muted-foreground" />
            </div>
          </div>

          <div class="flex items-center justify-between text-xs">
            <span class="text-muted-foreground">
              {{ q.answered ? `Score: ${q.earnedMarks}/${q.marks}` : "Not answered" }}
            </span>
            <span v-if="q.aiScore != null" class="font-medium" :class="aiScoreClass(q.aiScore)">
              AI: {{ q.aiScore }}/100
            </span>
          </div>

          <div
            v-if="q.wrong"
            class="text-xs bg-danger/10 border border-danger/20 rounded p-2 text-danger"
          >
            <strong>Area to improve:</strong> Review this question type and related concepts
          </div>
        </div>
      </div>
    </div>

    <div class="rounded-xl bg-card border">
      <div class="p-4 border-b bg-muted/30 flex items-center justify-between gap-3">
        <div>
          <h3 class="font-semibold">Supplementary Practice</h3>
          <p class="text-xs text-muted-foreground mt-1">
            Generates a new practice set based on your wrong answers, saved to database.
          </p>
        </div>
        <Button variant="outline" :disabled="isGenerating" @click="emit('generate')">
          <template v-if="isGenerating">
            <Spinner class="mr-2 size-4" />
            Generating...
          </template>
          <template v-else>
            <Icon icon="lucide:sparkles" class="mr-2 size-4" />
            Generate Practice Set
          </template>
        </Button>
      </div>
      <div class="p-4 space-y-3">
        <p class="text-sm text-muted-foreground">
          After generating, you can choose whether to open it.
        </p>
        <div
          v-if="lastPaperId"
          class="flex items-center justify-between gap-3 rounded-lg border p-3 bg-muted/20"
        >
          <p class="text-sm">
            Latest created:
            <span class="preserve-case font-medium">{{ lastPaperTitle || "Practice set" }}</span>
          </p>
          <Button variant="outline" size="sm" @click="emit('open', lastPaperId)">Open</Button>
        </div>
      </div>
    </div>

    <div class="flex gap-2 pt-4 border-t">
      <Button variant="outline" class="flex-1" @click="emit('back')">
        <Icon icon="lucide:arrow-left" class="mr-2 size-4" />
        Back to Practice
      </Button>
      <Button variant="outline" class="flex-1" @click="emit('newExam')">
        <Icon icon="lucide:plus" class="mr-2 size-4" />
        New Exam
      </Button>
    </div>
  </div>
</template>
