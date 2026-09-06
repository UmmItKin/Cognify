<script setup lang="ts">
import type { GeneratedQuestion } from "@/lib/exam-types"

defineProps<{
  question: GeneratedQuestion
  index: number
  sectionMarks: number
  showAnswers: boolean
}>()
</script>

<template>
  <div class="py-4 border-b last:border-b-0">
    <div class="flex items-start gap-3">
      <span
        class="shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center text-sm font-medium"
      >
        {{ index + 1 }}
      </span>
      <div class="flex-1 space-y-3">
        <p class="preserve-case font-medium">{{ question.question }}</p>

        <div v-if="question.type === 'multiple-choice' && question.options" class="grid gap-2 ml-2">
          <div
            v-for="(opt, i) in question.options"
            :key="i"
            class="preserve-case p-2 rounded border"
            :class="
              showAnswers && opt.startsWith(String(question.answer))
                ? 'bg-success/20 border-success'
                : 'bg-muted/50'
            "
          >
            {{ opt }}
          </div>
        </div>

        <div v-else-if="question.type === 'true-false'" class="flex gap-4 ml-2">
          <div
            class="px-4 py-2 rounded border"
            :class="showAnswers && question.answer === true ? 'bg-success/20 border-success' : 'bg-muted/50'"
          >
            True
          </div>
          <div
            class="px-4 py-2 rounded border"
            :class="showAnswers && question.answer === false ? 'bg-success/20 border-success' : 'bg-muted/50'"
          >
            False
          </div>
        </div>

        <div v-else-if="question.type === 'fill-blank'" class="ml-2">
          <div v-if="showAnswers" class="preserve-case p-2 rounded bg-success/20 border border-success">
            <strong>Answer:</strong> {{ question.answer }}
          </div>
          <div v-else class="border-b-2 border-dashed w-48 py-2 text-muted-foreground">
            (Your answer)
          </div>
        </div>

        <div v-else-if="question.type === 'short-answer'" class="ml-2">
          <div v-if="showAnswers" class="p-3 rounded bg-success/20 border border-success space-y-2">
            <p class="preserve-case"><strong>Answer:</strong> {{ question.answer }}</p>
            <div v-if="question.keyPoints?.length" class="preserve-case text-sm text-muted-foreground">
              <strong>Key Points:</strong> {{ question.keyPoints.join(", ") }}
            </div>
          </div>
          <div v-else class="border rounded p-3 min-h-[80px] bg-muted/30 text-muted-foreground">
            (Write your answer here)
          </div>
        </div>

        <div v-else-if="question.type === 'essay'" class="ml-2">
          <div v-if="showAnswers" class="p-3 rounded bg-success/20 border border-success space-y-3">
            <p class="preserve-case"><strong>Model Answer:</strong> {{ question.answer }}</p>
            <div v-if="question.rubric" class="text-sm space-y-1 border-t pt-2 mt-2">
              <p class="font-medium">Marking Rubric:</p>
              <p
                v-for="(desc, level) in question.rubric"
                :key="level"
                class="preserve-case text-muted-foreground"
              >
                <span class="capitalize font-medium">{{ level }}:</span> {{ desc }}
              </p>
            </div>
          </div>
          <div v-else class="border rounded p-3 min-h-[120px] bg-muted/30 text-muted-foreground">
            (Write your essay here)
          </div>
        </div>

        <div
          v-if="showAnswers && question.explanation"
          class="preserve-case ml-2 p-2 rounded bg-primary/10 border border-primary/30 text-sm"
        >
          <strong>Explanation:</strong> {{ question.explanation }}
        </div>

        <div class="text-xs text-muted-foreground ml-2">[{{ sectionMarks }} marks]</div>
      </div>
    </div>
  </div>
</template>
