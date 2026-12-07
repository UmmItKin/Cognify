<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import { VueMonacoEditor } from "@guolao/vue-monaco-editor"
import { toast } from "vue-sonner"
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  FileUp,
  Info,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-vue-next"
import Button from "@/components/ui/Button.vue"
import Spinner from "@/components/ui/Spinner.vue"
import Select from "@/components/ui/Select.vue"
import SelectContent from "@/components/ui/SelectContent.vue"
import SelectItem from "@/components/ui/SelectItem.vue"
import SelectTrigger from "@/components/ui/SelectTrigger.vue"
import MarkdownRenderer from "@/components/ui/MarkdownRenderer.vue"
import DiffView from "@/components/features/document/DiffView.vue"
import { callLLMStream, hasAuthToken, type TokenUsage } from "@/lib/api/config"
import { useTopLoader } from "@/composables/use-top-loader"
import type { DocumentResult } from "@/composables/use-document-processor"
import nodejsReviewPrompt from "@/prompts/nodejs-review.md?raw"

interface ReviewIssue {
  severity: "error" | "warning" | "tip"
  message: string
}

interface ReviewResult extends DocumentResult {
  passed: boolean
  summary: string
  issues: ReviewIssue[]
}

const LANGUAGES = [
  { id: "javascript", label: "JavaScript (Node.js)", filename: "solution.mjs" },
  { id: "typescript", label: "TypeScript", filename: "solution.ts" },
  { id: "java", label: "Java", filename: "Main.java" },
  { id: "python", label: "Python", filename: "solution.py" },
  { id: "go", label: "Go", filename: "main.go" },
  { id: "sql", label: "SQL", filename: "query.sql" },
  { id: "plaintext", label: "Other / Plain Text", filename: "solution.txt" },
]

const selectedLangId = ref(LANGUAGES[0].id)
const currentLang = computed(() => LANGUAGES.find((l) => l.id === selectedLangId.value) ?? LANGUAGES[0])

const fileInput = ref<HTMLInputElement | null>(null)
const fileName = ref("")
const problemMarkdown = ref("")
const code = ref("")

const isChecking = ref(false)
const stageMessage = ref("")
const review = ref<ReviewResult | null>(null)
const lastUsage = ref<TokenUsage | null>(null)
const topLoader = useTopLoader()

const isDark = ref(false)
let observer: MutationObserver | null = null

onMounted(() => {
  const syncTheme = () => {
    isDark.value = document.documentElement.classList.contains("dark")
  }
  syncTheme()
  observer = new MutationObserver(syncTheme)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
})

onUnmounted(() => {
  observer?.disconnect()
})

function onBeforeMount(monaco: typeof import("monaco-editor")) {
  monaco.editor.defineTheme("tokyo-night", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "565f89", fontStyle: "italic" },
      { token: "keyword", foreground: "bb9af7" },
      { token: "string", foreground: "9ece6a" },
      { token: "number", foreground: "ff9e64" },
      { token: "type", foreground: "2ac3de" },
      { token: "function", foreground: "7aa2f7" },
      { token: "variable", foreground: "c0caf5" },
      { token: "operator", foreground: "89ddff" },
    ],
    colors: {
      "editor.background": "#1a1b26",
      "editor.foreground": "#c0caf5",
      "editorLineNumber.foreground": "#3b4261",
      "editorLineNumber.activeForeground": "#737aa2",
      "editor.selectionBackground": "#283457",
      "editor.lineHighlightBackground": "#292e42",
      "editorCursor.foreground": "#c0caf5",
    },
  })
}

function onMount(_editor: unknown, monaco: typeof import("monaco-editor")) {
  onBeforeMount(monaco)
  monaco.editor.setTheme(isDark.value ? "tokyo-night" : "vs")
}

function onSelectLanguage(value: unknown) {
  selectedLangId.value = String(value)
}

function triggerUpload() {
  fileInput.value?.click()
}

async function onFileSelected(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  problemMarkdown.value = await file.text()
  fileName.value = file.name
  review.value = null
  lastUsage.value = null
  input.value = ""
  toast.success(`Loaded ${file.name}`)
}

function clearCode() {
  code.value = ""
  review.value = null
}

function applyFix() {
  if (!review.value?.processedText) return
  code.value = review.value.processedText
  toast.success("Applied suggested fix to editor")
}

async function handleCheck() {
  if (!problemMarkdown.value.trim()) {
    toast.warning("Please upload a .md problem file first")
    return
  }
  if (!code.value.trim()) {
    toast.warning("Write some code first")
    return
  }
  if (!hasAuthToken()) {
    toast.error("Please sign in to check your code")
    return
  }

  isChecking.value = true
  stageMessage.value = "Starting Antigravity ACP..."
  review.value = null
  topLoader.start()

  const userPayload = `LANGUAGE: ${currentLang.value.label}\n\nPROBLEM (.md):\n${problemMarkdown.value}\n\nUSER CODE:\n${code.value}`

  try {
    const data = await callLLMStream(nodejsReviewPrompt, userPayload, {
      mode: fileName.value ? `${currentLang.value.label}: ${fileName.value}` : `${currentLang.value.label} Review`,
      inputText: code.value,
      temperature: 0.3,
      onProgress: (ev) => {
        stageMessage.value = ev.message
        const map: Record<string, number> = { starting: 20, session: 45, thinking: 70, generating: 90 }
        if (map[ev.stage]) topLoader.set(map[ev.stage])
      },
    })

    lastUsage.value = data.usage ?? null
    const raw = (data.choices?.[0]?.message?.content ?? "").trim()
    const clean = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim()
    const parsed = JSON.parse(clean) as ReviewResult
    review.value = parsed
    toast.success(parsed.passed ? "Looks solid!" : "Review complete — see feedback & diff")
  } catch (err) {
    toast.error("Check failed", {
      description: err instanceof Error ? err.message : "Failed to review code",
    })
  } finally {
    isChecking.value = false
    stageMessage.value = ""
    topLoader.done()
  }
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <input
      ref="fileInput"
      type="file"
      accept=".md,.markdown,text/markdown"
      class="hidden"
      @change="onFileSelected"
    />

    <div class="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-card px-5 py-3.5">
      <div class="flex flex-wrap items-center gap-3">
        <Button variant="outline" class="rounded-full px-4" @click="triggerUpload">
          <FileUp class="mr-2 size-4 text-primary" />
          {{ fileName || "Upload .md" }}
        </Button>

        <Select :model-value="selectedLangId" @update:model-value="onSelectLanguage">
          <SelectTrigger class="w-auto gap-2 border-0 bg-muted/60 hover:bg-muted text-foreground h-9 px-4 rounded-full">
            <Code2 class="size-3.5 text-primary" />
            <span class="font-medium">{{ currentLang.label }}</span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="lang in LANGUAGES" :key="lang.id" :value="lang.id">
              {{ lang.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="flex items-center gap-2">
        <Button variant="outline" class="rounded-full px-4" :disabled="isChecking" @click="clearCode">
          <RotateCcw class="mr-1.5 size-3.5" />
          Clear
        </Button>
        <Button class="rounded-full px-5" :disabled="isChecking" @click="handleCheck">
          <Spinner v-if="isChecking" class="mr-2 size-4" />
          <Play v-else class="mr-1.5 size-3.5" />
          {{ isChecking ? stageMessage || "Checking..." : "Check Code" }}
        </Button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-5 flex flex-col gap-4 min-w-0">
        <div class="rounded-3xl bg-card p-5 space-y-3 max-h-[calc(100vh-15rem)] overflow-y-auto">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold text-foreground">
              {{ fileName || "Problem Specification" }}
            </h2>
          </div>

          <MarkdownRenderer
            v-if="problemMarkdown"
            class="preserve-case"
            :content="problemMarkdown"
          />
          <div v-else class="py-10 text-center space-y-3">
            <p class="text-sm text-muted-foreground">
              Upload a <code>.md</code> file containing your exercise or specification.
            </p>
            <Button variant="outline" class="rounded-full px-5" @click="triggerUpload">
              <FileUp class="mr-2 size-4" />
              Choose .md file
            </Button>
          </div>
        </div>

        <div v-if="review" class="rounded-3xl bg-card p-5 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <CheckCircle2 v-if="review.passed" class="size-5 text-success" />
              <AlertTriangle v-else class="size-5 text-warning" />
              <h3 class="text-sm font-semibold">
                {{ review.passed ? "Passed Review" : "Suggested Improvements" }}
              </h3>
            </div>
            <span v-if="lastUsage" class="text-xs font-mono text-muted-foreground">
              {{ lastUsage.totalTokens.toLocaleString() }} tokens
            </span>
          </div>

          <p class="preserve-case text-sm text-muted-foreground leading-relaxed">
            {{ review.summary }}
          </p>

          <div v-if="review.issues?.length" class="space-y-2">
            <div
              v-for="(issue, idx) in review.issues"
              :key="idx"
              class="flex items-start gap-2.5 rounded-2xl bg-muted/40 p-3 text-xs"
            >
              <XCircle v-if="issue.severity === 'error'" class="size-4 shrink-0 text-danger mt-0.5" />
              <AlertTriangle v-else-if="issue.severity === 'warning'" class="size-4 shrink-0 text-warning mt-0.5" />
              <Info v-else class="size-4 shrink-0 text-primary mt-0.5" />
              <span class="preserve-case leading-relaxed">{{ issue.message }}</span>
            </div>
          </div>

          <div v-if="review.processedText && review.processedText !== code" class="pt-1">
            <Button size="sm" variant="outline" class="rounded-full px-4" @click="applyFix">
              <Sparkles class="mr-1.5 size-3.5" />
              Apply Suggested Fix
            </Button>
          </div>
        </div>

        <div v-if="review" class="rounded-3xl bg-card p-5 space-y-3 overflow-hidden">
          <h3 class="text-sm font-semibold">Diff</h3>
          <DiffView :result="review" />
        </div>
      </div>

      <div class="lg:col-span-7 flex flex-col min-w-0 rounded-3xl bg-card overflow-hidden">
        <div class="flex items-center justify-between border-b px-5 py-2.5 text-xs text-muted-foreground">
          <span class="font-medium text-foreground">{{ currentLang.filename }}</span>
          <span class="font-mono">VS Code · {{ currentLang.label }}</span>
        </div>
        <div class="h-[calc(100vh-15rem)] min-h-[560px] w-full">
          <VueMonacoEditor
            v-model:value="code"
            :language="currentLang.id"
            :theme="isDark ? 'tokyo-night' : 'vs'"
            @before-mount="onBeforeMount"
            @mount="onMount"
            :options="{
              minimap: { enabled: false },
              fontSize: 14,
              tabSize: 2,
              wordWrap: 'on',
              automaticLayout: true,
              scrollBeyondLastLine: false,
              padding: { top: 14, bottom: 14 },
            }"
          />
        </div>
      </div>
    </div>
  </div>
</template>
