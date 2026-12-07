<script setup lang="ts">
import { computed, ref } from "vue"
import { toast } from "vue-sonner"
import { Pen } from "lucide-vue-next"
import Button from "@/components/ui/Button.vue"
import Spinner from "@/components/ui/Spinner.vue"
import MarkdownRenderer from "@/components/ui/MarkdownRenderer.vue"
import Dialog from "@/components/ui/Dialog.vue"
import DialogContent from "@/components/ui/DialogContent.vue"
import DialogDescription from "@/components/ui/DialogDescription.vue"
import DialogFooter from "@/components/ui/DialogFooter.vue"
import DialogHeader from "@/components/ui/DialogHeader.vue"
import DialogTitle from "@/components/ui/DialogTitle.vue"
import Select from "@/components/ui/Select.vue"
import SelectContent from "@/components/ui/SelectContent.vue"
import SelectItem from "@/components/ui/SelectItem.vue"
import SelectTrigger from "@/components/ui/SelectTrigger.vue"
import DiffView from "./DiffView.vue"
import ShortenView from "./ShortenView.vue"
import { useDocumentProcessor } from "@/composables/use-document-processor"

import normalPrompt from "@/prompts/documents/normal.md?raw"
import chitChatPrompt from "@/prompts/documents/chit-chat.md?raw"
import academicPrompt from "@/prompts/documents/academic.md?raw"
import shortenPrompt from "@/prompts/documents/shorten.md?raw"
import reductionPrompt from "@/prompts/documents/reduction.md?raw"
import enhancedHumanPrompt from "@/prompts/documents/enhanced.md?raw"
import grammarFixPrompt from "@/prompts/documents/grammar-fix.md?raw"
import documentWithDiffPrompt from "@/prompts/documents/with-diff.md?raw"
import organizePrompt from "@/prompts/documents/organize.md?raw"
import braindumpPrompt from "@/prompts/documents/braindump.md?raw"

const MODES = [
  { id: "Normal", label: "Normal", description: "Standard text processing" },
  { id: "Enhanced Human", label: "Enhanced Human", description: "More natural, conversational" },
  { id: "Grammar Fix", label: "Grammar Fix", description: "Fix grammar only" },
  { id: "Chit-chat", label: "Chit-chat", description: "Casual, friendly tone" },
  { id: "Academic", label: "Academic", description: "Formal academic style" },
  { id: "Shorten", label: "Shorten", description: "Condense text" },
  { id: "Reduction", label: "Reduction", description: "Reduce to specific word count" },
  { id: "Organize", label: "Organize", description: "Restructure messy text" },
  {
    id: "Brain Dump",
    label: "Brain Dump",
    description: "Turn scattered thoughts into structured content",
  },
] as const

type ModeId = (typeof MODES)[number]["id"]

const PROMPTS: Record<string, string> = {
  Normal: normalPrompt,
  "Enhanced Human": enhancedHumanPrompt,
  "Grammar Fix": grammarFixPrompt,
  "Chit-chat": chitChatPrompt,
  Academic: academicPrompt,
  Shorten: shortenPrompt,
  Reduction: reductionPrompt,
  Organize: organizePrompt,
  "Brain Dump": braindumpPrompt,
}

const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0)

const selectedMode = ref<ModeId>("Normal")
const inputText = ref("")
const targetWords = ref("")
const showDialog = ref(false)

const { isLoading, outputText, diffResult, shortenResult, progress, process, cancel } =
  useDocumentProcessor()

const PROGRESS_STEPS = [
  { id: "starting", label: "Start ACP" },
  { id: "session", label: "Create session" },
  { id: "thinking", label: "Thinking" },
  { id: "generating", label: "Generating" },
]

function stepIndex(stage?: string) {
  const idx = PROGRESS_STEPS.findIndex((s) => s.id === stage)
  return idx === -1 ? 0 : idx
}

const inputWordCount = computed(() => countWords(inputText.value))
const outputWordCount = computed(() => countWords(outputText.value))
const suggestedTarget = computed(() => Math.round(inputWordCount.value * 0.7))
const currentModeLabel = computed(
  () => MODES.find((m) => m.id === selectedMode.value)?.label ?? ""
)

function onModeChange(value: unknown) {
  selectedMode.value = value as ModeId
}

function onTargetInput(e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (/^\d*$/.test(v)) targetWords.value = v
}

async function handleProcess() {
  if (selectedMode.value === "Reduction") {
    const target = Number.parseInt(targetWords.value, 10)
    if (!targetWords.value || Number.isNaN(target) || target <= 0) {
      toast.warning("Please enter a valid target word count")
      return
    }
    if (target >= inputWordCount.value) {
      toast.warning("Target must be less than current word count")
      return
    }
    const content = `CURRENT_WORDS: ${inputWordCount.value}\nTARGET_WORDS: ${target}\nTEXT:\n${inputText.value}`
    await process(content, reductionPrompt, selectedMode.value, true)
  } else if (selectedMode.value === "Brain Dump") {
    // Brain Dump returns Markdown rather than the diff JSON contract.
    await process(inputText.value, braindumpPrompt, selectedMode.value, false, true)
  } else {
    await process(
      inputText.value,
      documentWithDiffPrompt.replace("{{MODE}}", PROMPTS[selectedMode.value]),
      selectedMode.value
    )
  }
}

function handleButtonClick() {
  if (outputText.value.trim()) {
    showDialog.value = true
  } else {
    handleProcess()
  }
}

function confirmReplace() {
  showDialog.value = false
  handleProcess()
}

function copyOutput() {
  navigator.clipboard.writeText(outputText.value)
  toast.success("Copied!")
}
</script>

<template>
  <div class="flex flex-col gap-4 h-full">
    <div class="flex items-center gap-3 flex-wrap">
      <Select :model-value="selectedMode" @update:model-value="onModeChange">
        <SelectTrigger
          class="w-auto gap-2 border bg-primary/10 hover:bg-primary/20 text-primary h-9 px-3 rounded-full"
        >
          <Pen class="size-3.5" />
          <span>{{ currentModeLabel }}</span>
        </SelectTrigger>
        <SelectContent>
          <SelectItem v-for="mode in MODES" :key="mode.id" :value="mode.id">
            <div class="flex flex-col">
              <span>{{ mode.label }}</span>
              <span class="text-xs text-muted-foreground">{{ mode.description }}</span>
            </div>
          </SelectItem>
        </SelectContent>
      </Select>

      <div v-if="selectedMode === 'Reduction'" class="flex items-center gap-2">
        <label for="target-words" class="text-sm text-muted-foreground">Target:</label>
        <input
          id="target-words"
          :value="targetWords"
          type="text"
          inputmode="numeric"
          :placeholder="suggestedTarget > 0 ? `~${suggestedTarget}` : 'words'"
          class="w-24 h-9 px-3 rounded-full border bg-background text-sm text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          @input="onTargetInput"
        />
        <span class="text-sm text-muted-foreground">words</span>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0">
      <div class="flex flex-col gap-2 min-h-[200px]">
        <textarea
          v-model="inputText"
          placeholder="Paste your text here..."
          class="preserve-case flex-1 w-full min-h-[180px] rounded-lg border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
        />
        <span class="text-sm text-muted-foreground">{{ inputWordCount }} words</span>
      </div>

      <div class="flex flex-col gap-2 min-h-[300px]">
        <div class="relative flex-1 min-h-[280px] overflow-auto">
          <div v-if="shortenResult" class="h-full rounded-lg border bg-muted p-4 overflow-auto">
            <ShortenView :result="shortenResult" />
          </div>
          <div v-else-if="diffResult" class="h-full rounded-lg border bg-muted p-4 overflow-auto">
            <DiffView :result="diffResult" />
          </div>
          <div
            v-else-if="outputText"
            class="h-full rounded-lg border bg-muted px-4 py-3 overflow-auto"
          >
            <MarkdownRenderer
              v-if="selectedMode === 'Brain Dump'"
              class="preserve-case"
              :content="outputText"
            />
            <p v-else class="preserve-case text-sm whitespace-pre-wrap">{{ outputText }}</p>
          </div>
          <div
            v-else
            class="h-full rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground"
          >
            Processed text will appear here
          </div>

          <div
            v-if="isLoading"
            class="absolute inset-0 flex items-center justify-center bg-muted/80 rounded-lg"
          >
            <Spinner class="size-16 text-primary" />
          </div>
        </div>
        <span class="text-sm text-muted-foreground">{{ outputWordCount }} words</span>
      </div>
    </div>

    <div class="flex justify-center gap-3">
      <Button size="lg" :disabled="isLoading" @click="handleButtonClick">
        <template v-if="isLoading">
          <Spinner class="mr-2" />
          Processing...
        </template>
        <template v-else>Process Text</template>
      </Button>
      <Button v-if="outputText" size="lg" variant="outline" @click="copyOutput">Copy</Button>
    </div>
  </div>

  <Dialog v-model:open="showDialog">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Replace existing text?</DialogTitle>
        <DialogDescription>
          This will replace the current output. Continue?
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline" @click="showDialog = false">Cancel</Button>
        <Button @click="confirmReplace">Replace</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <Dialog :open="isLoading" @update:open="(open) => { if (!open) cancel() }">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <Spinner class="size-4 text-primary" />
          Processing Document
        </DialogTitle>
        <DialogDescription>
          {{ progress?.message || "Preparing request..." }}
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-3 py-2">
        <div class="grid grid-cols-4 gap-2">
          <div
            v-for="(step, idx) in PROGRESS_STEPS"
            :key="step.id"
            class="space-y-1.5"
          >
            <div
              class="h-1.5 rounded-full transition-colors"
              :class="
                idx <= stepIndex(progress?.stage)
                  ? 'bg-primary'
                  : 'bg-muted'
              "
            />
            <p
              class="text-xs truncate"
              :class="
                idx <= stepIndex(progress?.stage)
                  ? 'text-foreground font-medium'
                  : 'text-muted-foreground'
              "
            >
              {{ step.label }}
            </p>
          </div>
        </div>

        <div class="flex items-center justify-between text-xs text-muted-foreground pt-1">
          <span>Elapsed: {{ ((progress?.elapsedMs ?? 0) / 1000).toFixed(1) }}s</span>
          <span v-if="(progress?.chars ?? 0) > 0">{{ progress?.chars }} chars received</span>
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" @click="cancel">Cancel</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
