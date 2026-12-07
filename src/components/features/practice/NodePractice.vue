<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import { VueMonacoEditor } from "@guolao/vue-monaco-editor"
import { toast } from "vue-sonner"
import { CheckCircle2, Code2, Play, RotateCcw, Sparkles, AlertTriangle, Info, XCircle } from "lucide-vue-next"
import Button from "@/components/ui/Button.vue"
import Spinner from "@/components/ui/Spinner.vue"
import Select from "@/components/ui/Select.vue"
import SelectContent from "@/components/ui/SelectContent.vue"
import SelectItem from "@/components/ui/SelectItem.vue"
import SelectTrigger from "@/components/ui/SelectTrigger.vue"
import DiffView from "@/components/features/document/DiffView.vue"
import { callLLMStream, hasAuthToken, type TokenUsage } from "@/lib/api/config"
import { useTopLoader } from "@/composables/use-top-loader"
import type { DocumentResult } from "@/composables/use-document-processor"
import nodejsReviewPrompt from "@/prompts/nodejs-review.md?raw"

interface Problem {
  id: string
  title: string
  difficulty: "Easy" | "Medium" | "Hard"
  description: string
  requirements: string[]
  starterCode: string
}

interface ReviewIssue {
  severity: "error" | "warning" | "tip"
  message: string
}

interface ReviewResult extends DocumentResult {
  passed: boolean
  summary: string
  issues: ReviewIssue[]
}

const PROBLEMS: Problem[] = [
  {
    id: "http-json-router",
    title: "1. HTTP JSON Router",
    difficulty: "Easy",
    description:
      "Build a native Node.js HTTP server using `node:http` that handles `GET /health` and `POST /echo`.",
    requirements: [
      "`GET /health` returns 200 `{ ok: true }` with `application/json` header.",
      "`POST /echo` parses JSON body safely, returning 400 on invalid JSON and 200 with the parsed JSON.",
      "Any other route returns 404 `{ error: 'Not found' }`.",
    ],
    starterCode: `import http from "node:http";

const server = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");

  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  // TODO: handle POST /echo and 404
});

server.listen(3000);
`,
  },
  {
    id: "rate-limiter",
    title: "2. Rate Limiter Middleware",
    difficulty: "Medium",
    description:
      "Implement an Express-style `(req, res, next)` rate limiter middleware allowing `maxRequests` per `windowMs` per client IP.",
    requirements: [
      "Track requests per IP using a `Map` without unbounded memory growth.",
      "Return HTTP 429 `{ error: 'Too many requests' }` with `Retry-After` header when exceeded.",
      "Call `next()` when under the limit.",
    ],
    starterCode: `export function createRateLimiter({ windowMs = 60_000, maxRequests = 10 } = {}) {
  const hits = new Map();

  return function rateLimiter(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    // TODO: implement window check, cleanup, 429 response, and next()
    next();
  };
}
`,
  },
  {
    id: "async-retry",
    title: "3. Async Fetch with Retry & Timeout",
    difficulty: "Medium",
    description:
      "Write `fetchJsonWithRetry(url, retries = 3, timeoutMs = 3000)` using native `fetch` and `AbortSignal.timeout`.",
    requirements: [
      "Abort individual attempts that exceed `timeoutMs`.",
      "Retry on network errors or 5xx responses, but NOT on 4xx client errors.",
      "Throw a clear error after exhausting all retries.",
    ],
    starterCode: `export async function fetchJsonWithRetry(url, retries = 3, timeoutMs = 3000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
    }
  }
}
`,
  },
  {
    id: "stream-lines",
    title: "4. Stream Log Parser",
    difficulty: "Hard",
    description:
      "Count `ERROR` lines in a large log file using `node:fs` streams and `node:readline` without loading the entire file into memory.",
    requirements: [
      "Use `createReadStream` + `readline.createInterface` with `crlfDelay: Infinity`.",
      "Handle stream errors cleanly and return `{ totalLines, errorLines }`.",
    ],
    starterCode: `import fs from "node:fs";
import readline from "node:readline";

export async function countErrors(filePath) {
  let totalLines = 0;
  let errorLines = 0;

  // TODO: stream file line by line
  return { totalLines, errorLines };
}
`,
  },
  {
    id: "custom",
    title: "5. Custom Server-Side Problem",
    difficulty: "Medium",
    description: "Write your own Node.js server-side problem statement and solution.",
    requirements: [],
    starterCode: `// Write your Node.js server-side code here
import http from "node:http";

`,
  },
]

const selectedId = ref(PROBLEMS[0].id)
const currentProblem = computed(() => PROBLEMS.find((p) => p.id === selectedId.value) ?? PROBLEMS[0])
const customPrompt = ref("Write a clean Node.js module and check it for bugs, edge cases, and best practices.")
const code = ref(PROBLEMS[0].starterCode)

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

function onSelectProblem(id: unknown) {
  const next = PROBLEMS.find((p) => p.id === String(id))
  if (!next) return
  selectedId.value = next.id
  code.value = next.starterCode
  review.value = null
  lastUsage.value = null
}

function resetCode() {
  code.value = currentProblem.value.starterCode
  review.value = null
}

function applyFix() {
  if (!review.value?.processedText) return
  code.value = review.value.processedText
  toast.success("Applied suggested fix to editor")
}

async function handleCheck() {
  if (!code.value.trim()) {
    toast.warning("Write some Node.js code first")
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

  const problemText =
    selectedId.value === "custom"
      ? customPrompt.value
      : `${currentProblem.value.title}\n${currentProblem.value.description}\nRequirements:\n- ${currentProblem.value.requirements.join("\n- ")}`

  const userPayload = `PROBLEM:\n${problemText}\n\nUSER CODE (Node.js):\n${code.value}`

  try {
    const data = await callLLMStream(nodejsReviewPrompt, userPayload, {
      mode: `Node.js: ${currentProblem.value.title}`,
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
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-card px-5 py-3.5">
      <div class="flex flex-wrap items-center gap-3">
        <Select :model-value="selectedId" @update:model-value="onSelectProblem">
          <SelectTrigger class="w-auto gap-2 border-0 bg-muted/60 hover:bg-muted text-foreground h-9 px-4 rounded-full">
            <Code2 class="size-4 text-primary" />
            <span class="font-medium">{{ currentProblem.title }}</span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="p in PROBLEMS" :key="p.id" :value="p.id">
              <div class="flex items-center justify-between gap-4">
                <span>{{ p.title }}</span>
                <span class="text-xs text-muted-foreground">{{ p.difficulty }}</span>
              </div>
            </SelectItem>
          </SelectContent>
        </Select>

        <span class="rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-muted-foreground">
          Node.js
        </span>
      </div>

      <div class="flex items-center gap-2">
        <Button variant="outline" class="rounded-full px-4" :disabled="isChecking" @click="resetCode">
          <RotateCcw class="mr-1.5 size-3.5" />
          Reset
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
        <div class="rounded-3xl bg-card p-5 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-semibold text-foreground">{{ currentProblem.title }}</h2>
            <span class="rounded-full bg-muted/60 px-2.5 py-0.5 text-xs text-muted-foreground">
              {{ currentProblem.difficulty }}
            </span>
          </div>

          <textarea
            v-if="selectedId === 'custom'"
            v-model="customPrompt"
            rows="3"
            class="w-full rounded-2xl bg-muted/50 px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
          />
          <template v-else>
            <p class="text-sm text-muted-foreground leading-relaxed">
              {{ currentProblem.description }}
            </p>
            <ul class="space-y-1.5 text-xs text-foreground/90">
              <li v-for="(req, i) in currentProblem.requirements" :key="i" class="flex items-start gap-2">
                <span class="text-primary font-mono">{{ i + 1 }}.</span>
                <span class="preserve-case">{{ req }}</span>
              </li>
            </ul>
          </template>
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
          <span class="font-medium text-foreground">solution.mjs</span>
          <span class="font-mono">VS Code · Node.js</span>
        </div>
        <div class="h-[540px] w-full">
          <VueMonacoEditor
            v-model:value="code"
            language="javascript"
            :theme="isDark ? 'vs-dark' : 'vs'"
            :options="{
              minimap: { enabled: false },
              fontSize: 14,
              tabSize: 2,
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
