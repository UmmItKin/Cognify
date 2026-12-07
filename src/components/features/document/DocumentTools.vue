<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { toast } from "vue-sonner"
import { Check, History, Pen, RefreshCw, Trash2 } from "lucide-vue-next"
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
import { getAgyUsage, type AgyUsageResponse } from "@/lib/api/config"
import {
  clearHistory,
  deleteHistoryEntry,
  getHistory,
  type HistoryEntry,
} from "@/lib/api/history"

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

const { isLoading, outputText, diffResult, shortenResult, lastUsage, progress, process, cancel } =
  useDocumentProcessor()

const PROGRESS_STEPS = [
  {
    id: "starting",
    label: "Start Antigravity ACP",
    detail: "Launching local agy acp runtime and verifying session auth",
  },
  {
    id: "session",
    label: "Create ACP Session",
    detail: "Allocating an isolated workspace session for this request",
  },
  {
    id: "thinking",
    label: "Model Thinking",
    detail: "Sending system instructions and analyzing your input text",
  },
  {
    id: "generating",
    label: "Generating Response",
    detail: "Streaming output chunks back from the model",
  },
]

const STAGE_PERCENT: Record<string, number> = {
  starting: 20,
  session: 45,
  thinking: 70,
  generating: 90,
}

const progressPercent = computed(() => STAGE_PERCENT[progress.value?.stage ?? "starting"] ?? 15)

function stepIndex(stage?: string) {
  const idx = PROGRESS_STEPS.findIndex((s) => s.id === stage)
  return idx === -1 ? 0 : idx
}

const quota = ref<AgyUsageResponse | null>(null)
const isLoadingQuota = ref(false)
const quotaError = ref<string | null>(null)

async function loadQuota() {
  isLoadingQuota.value = true
  quotaError.value = null
  try {
    quota.value = await getAgyUsage()
  } catch (err) {
    quotaError.value = err instanceof Error ? err.message : "Failed to load quota"
  } finally {
    isLoadingQuota.value = false
  }
}

function formatResetTime(iso: string) {
  if (!iso || iso.startsWith("1970-01-01")) return "Full"
  return new Date(iso).toLocaleString("zh-TW", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const historyItems = ref<HistoryEntry[]>([])
const isLoadingHistory = ref(false)

async function loadHistory() {
  isLoadingHistory.value = true
  try {
    historyItems.value = await getHistory(20)
  } catch {
    historyItems.value = []
  } finally {
    isLoadingHistory.value = false
  }
}

function restoreHistoryItem(item: HistoryEntry) {
  inputText.value = item.input_text
  outputText.value = item.output_text
  if (MODES.some((m) => m.id === item.mode)) {
    selectedMode.value = item.mode as ModeId
  }
  toast.success("Loaded from history")
}

async function removeHistoryItem(id: string) {
  try {
    await deleteHistoryEntry(id)
    historyItems.value = historyItems.value.filter((h) => h.id !== id)
  } catch {
    toast.error("Failed to delete history entry")
  }
}

async function handleClearHistory() {
  try {
    await clearHistory()
    historyItems.value = []
    toast.success("History cleared")
  } catch {
    toast.error("Failed to clear history")
  }
}

onMounted(() => {
  void loadQuota()
  void loadHistory()
})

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
  let ok = false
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
    ok = await process(content, reductionPrompt, selectedMode.value, {
      responseFormat: "shorten",
      rawInputText: inputText.value,
    })
  } else if (selectedMode.value === "Brain Dump") {
    ok = await process(inputText.value, braindumpPrompt, selectedMode.value, {
      responseFormat: "markdown",
    })
  } else {
    ok = await process(
      inputText.value,
      documentWithDiffPrompt.replace("{{MODE}}", PROMPTS[selectedMode.value]),
      selectedMode.value,
      { responseFormat: "diff" }
    )
  }
  if (ok) {
    void loadQuota()
    void loadHistory()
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
  <div class="flex flex-col gap-5">
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-3xl border bg-card px-5 py-3.5">
      <div class="flex flex-wrap items-center gap-3">
        <Select :model-value="selectedMode" @update:model-value="onModeChange">
          <SelectTrigger class="w-auto gap-2 border bg-background hover:bg-muted/50 text-foreground h-9 px-4 rounded-full">
            <Pen class="size-3.5 text-primary" />
            <span class="font-medium">{{ currentModeLabel }}</span>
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
            class="w-24 h-9 px-3 rounded-lg border bg-background text-sm text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            @input="onTargetInput"
          />
          <span class="text-sm text-muted-foreground">words</span>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <Button v-if="outputText" variant="outline" class="rounded-full px-5" @click="copyOutput">Copy</Button>
        <Button :disabled="isLoading" class="rounded-full px-5" @click="handleButtonClick">
          <template v-if="isLoading">
            <Spinner class="mr-2 size-4" />
            Processing...
          </template>
          <template v-else>Process Text</template>
        </Button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="flex flex-col rounded-3xl border bg-card overflow-hidden">
        <div class="flex items-center justify-between border-b px-4 py-2.5 text-xs text-muted-foreground">
          <span class="font-medium text-foreground">Input</span>
          <span class="font-mono">{{ inputWordCount }} words</span>
        </div>
        <textarea
          v-model="inputText"
          placeholder="Paste your text here..."
          class="preserve-case w-full min-h-[340px] bg-card px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none resize-none"
        />
      </div>

      <div class="flex flex-col rounded-3xl border bg-card overflow-hidden">
        <div class="flex items-center justify-between border-b px-4 py-2.5 text-xs text-muted-foreground">
          <span class="font-medium text-foreground">Output</span>
          <span class="font-mono">{{ outputWordCount }} words</span>
        </div>
        <div class="relative flex-1 min-h-[340px] overflow-auto">
          <div v-if="shortenResult" class="h-full p-4 overflow-auto">
            <ShortenView :result="shortenResult" />
          </div>
          <div v-else-if="diffResult" class="h-full p-4 overflow-auto">
            <DiffView :result="diffResult" />
          </div>
          <div v-else-if="outputText" class="h-full px-4 py-3 overflow-auto">
            <MarkdownRenderer
              v-if="selectedMode === 'Brain Dump'"
              class="preserve-case"
              :content="outputText"
            />
            <p v-else class="preserve-case text-sm whitespace-pre-wrap">{{ outputText }}</p>
          </div>
          <div v-else class="h-full px-4 py-3 text-sm text-muted-foreground">
            Processed text will appear here
          </div>

          <div
            v-if="isLoading"
            class="absolute inset-0 flex items-center justify-center bg-card/80"
          >
            <Spinner class="size-10 text-primary" />
          </div>
        </div>
      </div>
    </div>

    <div class="grid gap-4 md:grid-cols-2">
      <div class="rounded-3xl border bg-card p-5 space-y-2">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold">Last Run Token Usage</h3>
          <span v-if="lastUsage" class="text-xs font-mono text-primary">
            {{ lastUsage.totalTokens.toLocaleString() }} total
          </span>
        </div>
        <div v-if="lastUsage" class="grid grid-cols-3 gap-2 pt-1 text-xs">
          <div class="rounded-md bg-muted/40 p-2">
            <p class="text-muted-foreground">Input</p>
            <p class="font-mono font-medium">{{ lastUsage.inputTokens.toLocaleString() }}</p>
          </div>
          <div class="rounded-md bg-muted/40 p-2">
            <p class="text-muted-foreground">Output</p>
            <p class="font-mono font-medium">{{ lastUsage.outputTokens.toLocaleString() }}</p>
          </div>
          <div class="rounded-md bg-muted/40 p-2">
            <p class="text-muted-foreground">Thought</p>
            <p class="font-mono font-medium">{{ lastUsage.thoughtTokens.toLocaleString() }}</p>
          </div>
        </div>
        <p v-else class="text-xs text-muted-foreground">
          Run a document task to see input, output, and thinking token counts.
        </p>
      </div>

      <div class="rounded-3xl border bg-card p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold">Antigravity Quota</h3>
          <Button variant="ghost" size="sm" class="h-7 px-2 text-xs" :disabled="isLoadingQuota" @click="loadQuota">
            <RefreshCw class="mr-1 size-3" :class="isLoadingQuota ? 'animate-spin' : ''" />
            Refresh
          </Button>
        </div>

        <p v-if="quotaError" class="text-xs text-danger">{{ quotaError }}</p>
        <p v-else-if="isLoadingQuota && !quota" class="text-xs text-muted-foreground">
          Fetching account quota...
        </p>
        <div v-else-if="quota" class="space-y-3">
          <div v-for="group in quota.groups" :key="group.name" class="space-y-1.5">
            <p class="text-xs font-medium text-muted-foreground">{{ group.name }}</p>
            <div class="grid gap-2 sm:grid-cols-2">
              <div v-for="b in group.buckets" :key="b.id" class="space-y-1">
                <div class="flex items-center justify-between text-xs">
                  <span>{{ b.window === '5h' ? '5-Hour' : 'Weekly' }}</span>
                  <span class="font-mono">
                    {{ Math.round(b.remaining_fraction * 100) }}% left
                    <span class="text-muted-foreground">
                      ({{ Math.round((1 - b.remaining_fraction) * 100) }}% used)
                    </span>
                  </span>
                </div>
                <div class="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    class="h-full rounded-full transition-all"
                    :class="b.remaining_fraction < 0.2 ? 'bg-danger' : 'bg-primary'"
                    :style="{ width: `${Math.round(b.remaining_fraction * 100)}%` }"
                  />
                </div>
                <p class="text-xs text-muted-foreground">
                  Resets: {{ formatResetTime(b.reset_time) }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="rounded-3xl border bg-card p-5 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold flex items-center gap-2">
          <History class="size-4 text-primary" />
          History
        </h3>
        <div class="flex items-center gap-2">
          <Button
            v-if="historyItems.length > 0"
            variant="ghost"
            size="sm"
            class="h-7 px-2 text-xs text-danger hover:text-danger"
            @click="handleClearHistory"
          >
            Clear All
          </Button>
          <Button
            variant="ghost"
            size="sm"
            class="h-7 px-2 text-xs"
            :disabled="isLoadingHistory"
            @click="loadHistory"
          >
            <RefreshCw class="mr-1 size-3" :class="isLoadingHistory ? 'animate-spin' : ''" />
            Refresh
          </Button>
        </div>
      </div>

      <p v-if="isLoadingHistory && historyItems.length === 0" class="text-xs text-muted-foreground">
        Loading history...
      </p>
      <p v-else-if="historyItems.length === 0" class="text-xs text-muted-foreground">
        No saved document history yet.
      </p>
      <div v-else class="space-y-2 max-h-64 overflow-y-auto">
        <div
          v-for="item in historyItems"
          :key="item.id"
          class="flex items-start justify-between gap-3 rounded-md border p-2.5 hover:bg-muted/30 transition-colors"
        >
          <button
            type="button"
            class="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
            @click="restoreHistoryItem(item)"
          >
            <div class="flex items-center gap-2 text-xs">
              <span class="rounded bg-primary/15 px-1.5 py-0.5 font-medium text-primary">
                {{ item.mode }}
              </span>
              <span class="text-muted-foreground">
                {{ formatResetTime(item.created_at) }}
              </span>
              <span v-if="item.usage" class="font-mono text-muted-foreground">
                {{ item.usage.totalTokens.toLocaleString() }} tokens
              </span>
            </div>
            <p class="text-xs text-foreground truncate">{{ item.input_text }}</p>
          </button>
          <Button
            variant="ghost"
            size="icon"
            class="size-7 shrink-0 text-muted-foreground hover:text-danger"
            title="Delete history entry"
            @click="removeHistoryItem(item.id)"
          >
            <Trash2 class="size-3.5" />
          </Button>
        </div>
      </div>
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
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle class="flex items-center justify-between">
          <span class="flex items-center gap-2">
            <Spinner class="size-4 text-primary" />
            Processing Document
          </span>
          <span class="text-xs font-mono text-primary">{{ progressPercent }}%</span>
        </DialogTitle>
        <DialogDescription>
          {{ progress?.message || "Preparing request..." }}
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-4 py-2">
        <div class="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div
            class="h-full rounded-full bg-primary transition-all duration-300"
            :style="{ width: `${progressPercent}%` }"
          />
        </div>

        <div class="space-y-2">
          <div
            v-for="(step, idx) in PROGRESS_STEPS"
            :key="step.id"
            class="flex items-start gap-3 rounded-md border p-2.5 transition-colors"
            :class="
              idx === stepIndex(progress?.stage)
                ? 'border-primary/40 bg-primary/5'
                : 'border-border/60'
            "
          >
            <div class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-xs">
              <Check
                v-if="idx < stepIndex(progress?.stage)"
                class="size-3 text-success"
              />
              <Spinner
                v-else-if="idx === stepIndex(progress?.stage)"
                class="size-3 text-primary"
              />
              <span v-else class="text-muted-foreground">{{ idx + 1 }}</span>
            </div>
            <div class="min-w-0 flex-1">
              <p
                class="text-xs font-medium"
                :class="
                  idx <= stepIndex(progress?.stage)
                    ? 'text-foreground'
                    : 'text-muted-foreground'
                "
              >
                {{ step.label }}
              </p>
              <p class="text-xs text-muted-foreground">{{ step.detail }}</p>
            </div>
          </div>
        </div>

        <div v-if="progress?.logs?.length" class="rounded-md bg-muted/40 p-2.5 space-y-1 max-h-24 overflow-y-auto">
          <p
            v-for="(line, i) in progress.logs"
            :key="i"
            class="text-xs font-mono text-muted-foreground"
          >
            &gt; {{ line }}
          </p>
        </div>

        <div class="flex items-center justify-between text-xs text-muted-foreground">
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
