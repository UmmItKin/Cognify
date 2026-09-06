<script setup lang="ts">
import { computed } from "vue"
import { Icon } from "@iconify/vue"
import type { ShortenResult } from "@/composables/use-document-processor"

const props = defineProps<{ result: ShortenResult }>()

const feasibilityStyles: Record<string, string> = {
  easy: "bg-primary/10 text-primary border-primary/20",
  moderate: "bg-accent text-accent-foreground border-border",
  difficult: "bg-warning/10 text-warning border-warning/20",
  impossible: "bg-destructive/10 text-destructive border-destructive/20",
}

const stats = computed(() => [
  { label: "Current", value: props.result.analysis.currentWords, highlight: false },
  { label: "Target", value: props.result.analysis.targetWords, highlight: false },
  { label: "Achieved", value: props.result.actualWords, highlight: true },
])

const feasibilityLabel = computed(() => {
  const f = props.result.analysis.feasibility
  return f.charAt(0).toUpperCase() + f.slice(1)
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <h3 class="text-sm font-medium">Reduction Analysis</h3>
      <span
        class="px-2 py-1 rounded-md text-xs font-medium ring-1 ring-inset"
        :class="feasibilityStyles[result.analysis.feasibility]"
      >
        {{ feasibilityLabel }}
      </span>
    </div>

    <div class="grid grid-cols-3 gap-2">
      <div v-for="stat in stats" :key="stat.label" class="rounded-md border bg-card p-3 text-center">
        <p class="text-2xl font-semibold" :class="stat.highlight ? 'text-primary' : ''">
          {{ stat.value }}
        </p>
        <p class="text-xs text-muted-foreground">{{ stat.label }}</p>
      </div>
    </div>

    <div class="space-y-2">
      <div class="flex justify-between text-sm">
        <span class="text-muted-foreground">Reduction</span>
        <span class="font-medium">{{ result.analysis.reductionPercent.toFixed(1) }}%</span>
      </div>
      <div class="h-2 rounded-full bg-secondary overflow-hidden">
        <div
          class="h-full bg-primary transition-[width]"
          :style="{ width: `${Math.min(result.analysis.reductionPercent, 100)}%` }"
        />
      </div>
    </div>

    <p class="preserve-case text-sm text-muted-foreground p-3 rounded-md border bg-muted/50">
      {{ result.analysis.explanation }}
    </p>

    <div
      v-if="result.warning"
      class="flex gap-3 p-3 rounded-md border border-destructive/50 bg-destructive/10"
    >
      <Icon icon="lucide:triangle-alert" class="size-4 text-destructive shrink-0 mt-0.5" />
      <p class="preserve-case text-sm text-destructive">{{ result.warning }}</p>
    </div>

    <div v-if="result.shortenedText" class="space-y-2">
      <h4 class="text-sm font-medium">Shortened Text</h4>
      <div class="p-4 rounded-md border bg-card">
        <p class="preserve-case text-sm leading-relaxed whitespace-pre-wrap">
          {{ result.shortenedText }}
        </p>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div v-if="result.preservedElements?.length" class="p-3 rounded-md border bg-card">
        <div class="flex items-center gap-1.5 mb-2">
          <Icon icon="lucide:check" class="size-3.5 text-primary" />
          <h4 class="text-sm font-medium">Preserved</h4>
        </div>
        <ul class="preserve-case space-y-1 text-xs text-muted-foreground">
          <li v-for="(el, i) in result.preservedElements" :key="i">• {{ el }}</li>
        </ul>
      </div>
      <div v-if="result.removedElements?.length" class="p-3 rounded-md border bg-card">
        <div class="flex items-center gap-1.5 mb-2">
          <Icon icon="lucide:x" class="size-3.5 text-muted-foreground" />
          <h4 class="text-sm font-medium">Removed</h4>
        </div>
        <ul class="preserve-case space-y-1 text-xs text-muted-foreground">
          <li v-for="(el, i) in result.removedElements" :key="i">• {{ el }}</li>
        </ul>
      </div>
    </div>

    <div v-if="result.suggestions" class="flex gap-3 p-3 rounded-md border bg-muted/50">
      <Icon icon="lucide:lightbulb" class="size-4 text-primary shrink-0 mt-0.5" />
      <p class="preserve-case text-xs text-muted-foreground">{{ result.suggestions }}</p>
    </div>
  </div>
</template>
