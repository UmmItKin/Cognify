<script setup lang="ts">
import { ChevronRight, Code2, FileText, Gauge } from "lucide-vue-next"
import { useRouter } from "@/composables/use-router"

const { navigate } = useRouter()
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-col gap-8 py-6">
    <div class="flex flex-col items-center gap-3 text-center">
      <img src="/favicon.svg" alt="Cognify" class="size-16 rounded-2xl" />
      <h1 class="text-2xl sm:text-3xl font-normal tracking-tight text-foreground">
        Cognify Desktop
      </h1>
      <p class="text-sm text-muted-foreground max-w-lg">
        Local study & coding workspace powered by Antigravity ACP and SQLite.
      </p>
    </div>

    <div class="grid gap-5 sm:grid-cols-2">
      <a
        href="/document"
        class="group flex flex-col justify-between rounded-3xl bg-card transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md"
        @click.prevent="navigate('/document')"
      >
        <div class="flex items-start justify-between gap-4 p-6">
          <div class="space-y-1.5">
            <h2 class="text-lg font-medium text-foreground">Document Tools</h2>
            <p class="text-sm text-muted-foreground leading-relaxed">
              Humanize, fix grammar, shorten, or organize brain dumps with diff tracking.
            </p>
          </div>
          <div class="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <FileText class="size-6" />
          </div>
        </div>
        <div class="flex items-center justify-between border-t px-6 py-3.5 text-sm font-medium text-primary">
          <span>Open Document Tools</span>
          <ChevronRight class="size-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </a>

      <a
        href="/practice"
        class="group flex flex-col justify-between rounded-3xl bg-card transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md"
        @click.prevent="navigate('/practice')"
      >
        <div class="flex items-start justify-between gap-4 p-6">
          <div class="space-y-1.5">
            <h2 class="text-lg font-medium text-foreground">Code Practice</h2>
            <p class="text-sm text-muted-foreground leading-relaxed">
              NotebookLM multi-source study chat, VS Code Monaco editor, Init, Guide, and Diff.
            </p>
          </div>
          <div class="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <Code2 class="size-6" />
          </div>
        </div>
        <div class="flex items-center justify-between border-t px-6 py-3.5 text-sm font-medium text-primary">
          <span>Open Code Practice</span>
          <ChevronRight class="size-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </a>

      <a
        href="/settings"
        class="group flex flex-col justify-between rounded-3xl bg-card transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md sm:col-span-2"
        @click.prevent="navigate('/settings')"
      >
        <div class="flex items-start justify-between gap-4 p-6">
          <div class="space-y-1.5">
            <h2 class="text-lg font-medium text-foreground">Settings, Quota & History</h2>
            <p class="text-sm text-muted-foreground leading-relaxed">
              Monitor 5-hour and weekly Antigravity limits, ACP status, and saved SQLite history.
            </p>
          </div>
          <div class="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <Gauge class="size-6" />
          </div>
        </div>
        <div class="flex items-center justify-between border-t px-6 py-3.5 text-sm font-medium text-primary">
          <span>Open Settings</span>
          <ChevronRight class="size-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </a>
    </div>
  </div>
</template>
