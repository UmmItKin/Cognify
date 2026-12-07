<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue"
import { toast } from "vue-sonner"
import { Check, Pen } from "lucide-vue-next"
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
import { listLocalSkills, type LocalSkill } from "@/lib/api/config"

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

const SKILL_PREFIX = "skill:"
const selectedMode = ref<string>("Normal")
const localSkills = ref<LocalSkill[]>([])
const inputText = ref("")
const targetWords = ref("")
const showDialog = ref(false)

const { isLoading, outputText, diffResult, shortenResult, lastUsage, progress, process, cancel } =
  useDocumentProcessor()

const logsContainer = ref<HTMLElement | null>(null)
watch(
  () => progress.value?.logs?.length,
  async () => {
    await nextTick()
    if (logsContainer.value) {
      logsContainer.value.scrollTop = logsContainer.value.scrollHeight
    }
  }
)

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

const inputWordCount = computed(() => countWords(inputText.value))
const outputWordCount = computed(() => countWords(outputText.value))
const suggestedTarget = computed(() => Math.round(inputWordCount.value * 0.7))
const activeSkill = computed(() =>
  selectedMode.value.startsWith(SKILL_PREFIX)
    ? localSkills.value.find((s) => s.name === selectedMode.value.slice(SKILL_PREFIX.length)) ?? null
    : null
)
const currentModeLabel = computed(
  () => MODES.find((m) => m.id === selectedMode.value)?.label ?? activeSkill.value?.name ?? ""
)

function onModeChange(value: unknown) {
  selectedMode.value = String(value)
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
    await process(content, reductionPrompt, selectedMode.value, {
      responseFormat: "shorten",
      rawInputText: inputText.value,
    })
  } else if (activeSkill.value) {
    await process(inputText.value, activeSkill.value.content, `Skill: ${activeSkill.value.name}`, {
      responseFormat: "markdown",
    })
  } else if (selectedMode.value === "Brain Dump") {
    await process(inputText.value, braindumpPrompt, selectedMode.value, {
      responseFormat: "markdown",
    })
  } else {
    await process(
      inputText.value,
      documentWithDiffPrompt.replace("{{MODE}}", PROMPTS[selectedMode.value]),
      selectedMode.value,
      { responseFormat: "diff" }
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

onMounted(async () => {
  try {
    localSkills.value = await listLocalSkills()
  } catch {
    // ignore if running outside desktop runtime
  }
  const raw = sessionStorage.getItem("cognify-restore-history")
  if (!raw) return
  sessionStorage.removeItem("cognify-restore-history")
  try {
    const item = JSON.parse(raw) as { mode?: string; input_text?: string; output_text?: string }
    if (item.input_text) inputText.value = item.input_text
    if (item.mode) {
      if (MODES.some((m) => m.id === item.mode)) {
        selectedMode.value = item.mode
      } else if (item.mode.startsWith("Skill: ")) {
        const name = item.mode.slice("Skill: ".length)
        if (localSkills.value.some((s) => s.name === name)) {
          selectedMode.value = `${SKILL_PREFIX}${name}`
        }
      }
    }
    if (item.output_text) {
      const clean = item.output_text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim()
      try {
        const parsed = JSON.parse(clean)
        if ("analysis" in parsed) {
          shortenResult.value = parsed
          outputText.value = parsed.shortenedText || item.output_text
        } else if ("processedText" in parsed) {
          diffResult.value = parsed
          outputText.value = parsed.processedText
        } else {
          outputText.value = item.output_text
        }
      } catch {
        outputText.value = item.output_text
      }
    }
    toast.success("Restored from history")
  } catch {
    // ignore malformed restore payload
  }
})
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-card px-5 py-3.5">
      <div class="flex flex-wrap items-center gap-3">
        <Select :model-value="selectedMode" @update:model-value="onModeChange">
          <SelectTrigger class="w-auto gap-2 border-0 bg-muted/60 hover:bg-muted text-foreground h-9 px-4 rounded-full">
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

            <div
              v-if="localSkills.length > 0"
              class="my-1 border-t pt-1.5 px-2 py-1 text-[11px] font-medium text-muted-foreground"
            >
              Agent Skills ({{ localSkills.length }})
            </div>
            <SelectItem
              v-for="skill in localSkills"
              :key="skill.path"
              :value="`${SKILL_PREFIX}${skill.name}`"
            >
              <div class="flex flex-col max-w-xs">
                <span>{{ skill.name }}</span>
                <span v-if="skill.description" class="text-xs text-muted-foreground line-clamp-1">
                  {{ skill.description }}
                </span>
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
            class="w-24 h-9 px-3 rounded-full bg-muted/60 text-sm text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      <div class="flex flex-col min-w-0 rounded-3xl bg-card overflow-hidden">
        <div class="flex items-center justify-between border-b px-4 py-2.5 text-xs text-muted-foreground">
          <span class="font-medium text-foreground">Input</span>
          <span class="font-mono">{{ inputWordCount }} words</span>
        </div>
        <textarea
          v-model="inputText"
          wrap="soft"
          placeholder="Paste your text here..."
          class="preserve-case box-border w-full h-[380px] bg-card px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none resize-none whitespace-pre-wrap break-words overflow-x-hidden overflow-y-auto"
        />
      </div>

      <div class="flex flex-col min-w-0 rounded-3xl bg-card overflow-hidden">
        <div class="flex items-center justify-between border-b px-4 py-2.5 text-xs text-muted-foreground">
          <span class="font-medium text-foreground">Output</span>
          <span class="font-mono">{{ outputWordCount }} words</span>
        </div>
        <div class="relative h-[380px] overflow-y-auto overflow-x-hidden">
          <div v-if="shortenResult" class="p-4">
            <ShortenView :result="shortenResult" />
          </div>
          <div v-else-if="diffResult" class="p-4">
            <DiffView :result="diffResult" />
          </div>
          <div v-else-if="outputText" class="px-4 py-3">
            <MarkdownRenderer
              v-if="selectedMode === 'Brain Dump' || activeSkill"
              class="preserve-case"
              :content="outputText"
            />
            <p v-else class="preserve-case text-sm whitespace-pre-wrap break-words">{{ outputText }}</p>
          </div>
          <div v-else class="px-4 py-3 text-sm text-muted-foreground">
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

    <div v-if="lastUsage" class="rounded-3xl bg-card px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="font-medium text-foreground">Last Run Token Usage</span>
      <div class="flex items-center gap-4 font-mono text-muted-foreground">
        <span>Total: <strong class="text-primary">{{ lastUsage.totalTokens.toLocaleString() }}</strong></span>
        <span>In: {{ lastUsage.inputTokens.toLocaleString() }}</span>
        <span>Out: {{ lastUsage.outputTokens.toLocaleString() }}</span>
        <span>Thought: {{ lastUsage.thoughtTokens.toLocaleString() }}</span>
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
        <DialogTitle class="flex items-center justify-between pr-8">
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
            class="flex items-start gap-3 rounded-2xl p-3 transition-colors"
            :class="
              idx === stepIndex(progress?.stage)
                ? 'bg-primary/8'
                : 'bg-muted/40'
            "
          >
            <div class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-card text-xs">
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

        <div
          v-if="progress?.logs?.length"
          ref="logsContainer"
          class="rounded-md bg-muted/40 p-2.5 space-y-1 max-h-28 overflow-y-auto overflow-x-hidden"
        >
          <p
            v-for="(line, i) in progress.logs"
            :key="i"
            class="text-xs font-mono text-muted-foreground whitespace-pre-wrap break-words"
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
