<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { toast } from "vue-sonner"
import { Copy, Gauge, History, RefreshCw, Settings, Trash2 } from "lucide-vue-next"
import Button from "@/components/ui/Button.vue"
import Spinner from "@/components/ui/Spinner.vue"
import { isAuthenticated, getStoredUser } from "@/lib/api/auth"
import { getAgyUsage, type AgyUsageResponse } from "@/lib/api/config"
import {
  clearHistory,
  deleteHistoryEntry,
  getHistory,
  type HistoryEntry,
} from "@/lib/api/history"

const currentUser = computed(() => getStoredUser())

const quota = ref<AgyUsageResponse | null>(null)
const isLoadingQuota = ref(false)
const quotaError = ref<string | null>(null)

const historyItems = ref<HistoryEntry[]>([])
const isLoadingHistory = ref(false)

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

async function loadHistory() {
  isLoadingHistory.value = true
  try {
    historyItems.value = await getHistory(50)
  } catch {
    historyItems.value = []
  } finally {
    isLoadingHistory.value = false
  }
}

function formatDate(iso: string) {
  if (!iso || iso.startsWith("1970-01-01")) return "Full"
  return new Date(iso).toLocaleString("zh-TW", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

async function copyText(text: string) {
  await navigator.clipboard.writeText(text)
  toast.success("Copied output")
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

function isPracticeMode(mode: string) {
  return (
    mode === "Notebook Chat" ||
    mode.includes("Review") ||
    mode.startsWith("Node.js") ||
    mode.includes(": ")
  )
}

function openHistoryItem(item: HistoryEntry) {
  sessionStorage.setItem("cognify-restore-history", JSON.stringify(item))
  window.location.href = isPracticeMode(item.mode) ? "/practice" : "/document"
}

onMounted(() => {
  if (!isAuthenticated()) {
    window.location.href = "/login"
    return
  }
  void loadQuota()
  void loadHistory()
})
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-col gap-6">
    <div>
      <h1 class="text-2xl font-normal tracking-tight flex items-center gap-2.5">
        <Settings class="size-6 text-primary" />
        Settings
      </h1>
      <p class="text-sm text-muted-foreground mt-1">
        Antigravity ACP status, subscription quota, and saved MongoDB history.
      </p>
    </div>

    <div class="rounded-3xl bg-card p-6 space-y-2">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-medium">Active LLM Provider</h2>
        <span class="rounded-full bg-primary/12 px-3 py-1 text-xs font-medium text-primary">
          Antigravity ACP
        </span>
      </div>
      <p class="text-sm text-muted-foreground">
        Running locally via <code class="font-mono text-xs">agy acp</code> using
        {{ currentUser?.email || "your" }} subscription quota.
      </p>
    </div>

    <div class="rounded-3xl bg-card p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-medium flex items-center gap-2">
          <Gauge class="size-4 text-primary" />
          Antigravity Quota
        </h2>
        <Button
          variant="ghost"
          size="sm"
          class="h-8 rounded-full px-3 text-xs"
          :disabled="isLoadingQuota"
          @click="loadQuota"
        >
          <RefreshCw class="mr-1.5 size-3.5" :class="isLoadingQuota ? 'animate-spin' : ''" />
          Refresh
        </Button>
      </div>

      <div v-if="isLoadingQuota && !quota" class="flex items-center gap-2 text-xs text-muted-foreground py-2">
        <Spinner class="size-3.5 text-primary" />
        <span>Fetching account quota...</span>
      </div>
      <p v-else-if="quotaError" class="text-xs text-danger">{{ quotaError }}</p>
      <div v-else-if="quota" class="space-y-4">
        <div v-for="group in quota.groups" :key="group.name" class="space-y-2">
          <p class="text-xs font-medium text-muted-foreground">{{ group.name }}</p>
          <div class="grid gap-3 sm:grid-cols-2">
            <div v-for="b in group.buckets" :key="b.id" class="rounded-2xl bg-muted/40 p-3.5 space-y-1.5">
              <div class="flex items-center justify-between text-xs">
                <span class="font-medium">{{ b.window === "5h" ? "5-Hour" : "Weekly" }}</span>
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
                Resets: {{ formatDate(b.reset_time) }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="rounded-3xl bg-card p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-medium flex items-center gap-2">
          <History class="size-4 text-primary" />
          History
        </h2>
        <div class="flex items-center gap-2">
          <Button
            v-if="historyItems.length > 0"
            variant="ghost"
            size="sm"
            class="h-8 rounded-full px-3 text-xs text-danger hover:text-danger"
            @click="handleClearHistory"
          >
            Clear All
          </Button>
          <Button
            variant="ghost"
            size="sm"
            class="h-8 rounded-full px-3 text-xs"
            :disabled="isLoadingHistory"
            @click="loadHistory"
          >
            <RefreshCw class="mr-1.5 size-3.5" :class="isLoadingHistory ? 'animate-spin' : ''" />
            Refresh
          </Button>
        </div>
      </div>

      <div v-if="isLoadingHistory && historyItems.length === 0" class="flex items-center gap-2 text-xs text-muted-foreground py-2">
        <Spinner class="size-3.5 text-primary" />
        <span>Loading history...</span>
      </div>
      <p v-else-if="historyItems.length === 0" class="text-xs text-muted-foreground">
        No saved history yet.
      </p>
      <div v-else class="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
        <div
          v-for="item in historyItems"
          :key="item.id"
          class="rounded-2xl bg-muted/40 p-3.5 space-y-2 hover:bg-muted/70 transition-colors cursor-pointer"
          @click="openHistoryItem(item)"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="rounded-full bg-primary/12 px-2.5 py-0.5 font-medium text-primary">
                {{ item.mode }}
              </span>
              <span class="text-muted-foreground">{{ formatDate(item.created_at) }}</span>
              <span v-if="item.usage" class="font-mono text-muted-foreground">
                {{ item.usage.totalTokens.toLocaleString() }} tokens
              </span>
            </div>
            <div class="flex items-center gap-1 shrink-0" @click.stop>
              <Button
                variant="ghost"
                size="icon"
                class="size-7 rounded-full text-muted-foreground hover:text-foreground"
                title="Copy output"
                @click="copyText(item.output_text)"
              >
                <Copy class="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="size-7 rounded-full text-muted-foreground hover:text-danger"
                title="Delete entry"
                @click="removeHistoryItem(item.id)"
              >
                <Trash2 class="size-3.5" />
              </Button>
            </div>
          </div>
          <p class="preserve-case text-xs text-foreground line-clamp-2">{{ item.input_text }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
