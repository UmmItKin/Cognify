<script setup lang="ts">
import { Icon } from "@iconify/vue"
import Dialog from "@/components/ui/Dialog.vue"
import DialogContent from "@/components/ui/DialogContent.vue"
import DialogDescription from "@/components/ui/DialogDescription.vue"
import DialogHeader from "@/components/ui/DialogHeader.vue"
import DialogTitle from "@/components/ui/DialogTitle.vue"
import Spinner from "@/components/ui/Spinner.vue"

const props = defineProps<{
  open: boolean
  stage: string
  detail?: string
  generated: number
  target: number
  percent: number
  elapsedSeconds: number
  startedAt: number | null
  steps: readonly string[]
  currentStepIndex: number
  log: Array<{ at: number; message: string }>
}>()

function mmss(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

function since(at: number) {
  return mmss(props.startedAt ? (at - props.startedAt) / 1000 : 0)
}
</script>

<template>
  <Dialog :open="open">
    <DialogContent
      :show-close-button="false"
      class="sm:max-w-xl"
      @escape-key-down.prevent
      @pointer-down-outside.prevent
    >
      <DialogHeader>
        <DialogTitle class="text-xl">Generating exam paper</DialogTitle>
        <DialogDescription>
          {{ stage }}{{ detail ? ` — ${detail}` : "" }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex items-center gap-3">
        <Spinner class="size-6" />
        <div class="text-sm text-muted-foreground">
          {{
            generated > 0
              ? `Progress: ${generated}/${target} questions (${percent}%)`
              : `Target: ${target} questions`
          }}
          {{ startedAt ? ` • Elapsed: ${mmss(elapsedSeconds)}` : "" }}
        </div>
      </div>

      <div class="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          v-if="generated > 0"
          class="h-full bg-primary transition-[width]"
          :style="{ width: `${percent}%` }"
        />
        <div v-else class="h-full w-1/3 bg-primary/80 animate-pulse" />
      </div>

      <div class="text-xs text-muted-foreground">
        This can take a while for long notes or multiple PDFs.
      </div>

      <div class="mt-2 rounded-lg border bg-muted/20 p-3">
        <div class="text-xs font-medium text-muted-foreground mb-2">Process</div>
        <div class="grid gap-1">
          <div v-for="(label, i) in steps" :key="label" class="flex items-center gap-2">
            <span
              class="inline-flex size-4 items-center justify-center rounded-full border"
              :class="
                i < currentStepIndex
                  ? 'bg-primary text-primary-foreground border-primary'
                  : i === currentStepIndex
                    ? 'border-primary'
                    : 'border-muted-foreground/30'
              "
            >
              <Icon v-if="i < currentStepIndex" icon="lucide:check" class="size-3" />
              <span v-else-if="i === currentStepIndex" class="size-2 rounded-full bg-primary" />
            </span>
            <span
              class="text-sm"
              :class="i === currentStepIndex ? 'text-foreground' : 'text-muted-foreground'"
            >
              {{ label }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="log.length > 0" class="mt-3 rounded-lg border bg-muted/20 p-3">
        <div class="flex items-center justify-between mb-2">
          <div class="text-xs font-medium text-muted-foreground">Log</div>
          <div class="text-xs text-muted-foreground">{{ log.length }} updates</div>
        </div>
        <div class="max-h-40 overflow-auto pr-1">
          <div class="grid gap-1">
            <div
              v-for="(item, idx) in log"
              :key="`${item.at}-${idx}`"
              class="flex items-start gap-2 text-sm"
            >
              <span class="mt-1 inline-flex size-2 rounded-full bg-muted-foreground/40" />
              <div class="flex-1">
                <div class="text-xs text-muted-foreground">+{{ since(item.at) }}</div>
                <div class="preserve-case text-foreground/90">{{ item.message }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
