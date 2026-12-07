<script setup lang="ts">
import { computed } from "vue"
import { ChevronRight, Code2, FileText, Gauge, Settings, UserRound } from "lucide-vue-next"
import { useAuth } from "@/composables/use-auth"

const { user, isAuthenticated } = useAuth()

const displayName = computed(() => user.value?.display_name || user.value?.email || "")
const initials = computed(() =>
  displayName.value
    .split(/[\s@]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("")
)
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-col gap-8 py-4">
    <div class="flex flex-col items-center gap-3 text-center">
      <div
        v-if="isAuthenticated && user"
        class="flex size-20 items-center justify-center rounded-full bg-primary text-2xl font-semibold text-primary-foreground"
      >
        {{ initials }}
      </div>
      <div
        v-else
        class="flex size-20 items-center justify-center rounded-full bg-primary/12 text-primary"
      >
        <UserRound class="size-9" />
      </div>

      <h1 class="text-2xl sm:text-3xl font-normal tracking-tight text-foreground">
        {{ isAuthenticated && user ? `Welcome, ${user.display_name || user.email}` : "Welcome to Cognify" }}
      </h1>
      <p class="text-sm text-muted-foreground max-w-lg">
        Manage your documents, Antigravity ACP quota, and saved MongoDB processing history.
      </p>
    </div>

    <div class="grid gap-5 sm:grid-cols-2">
      <a
        href="/document"
        class="group flex flex-col justify-between rounded-3xl bg-card transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md"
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
        class="group flex flex-col justify-between rounded-3xl bg-card transition-colors hover:bg-card/80"
      >
        <div class="flex items-start justify-between gap-4 p-6">
          <div class="space-y-1.5">
            <h2 class="text-lg font-medium text-foreground">Code Practice</h2>
            <p class="text-sm text-muted-foreground leading-relaxed">
              Upload any .md problem, write code in VS Code (Java, Node.js, etc.), and check with ACP.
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
        href="/document"
        class="group flex flex-col justify-between rounded-3xl bg-card transition-colors hover:bg-card/80"
      >
        <div class="flex items-start justify-between gap-4 p-6">
          <div class="space-y-1.5">
            <h2 class="text-lg font-medium text-foreground">Quota & History</h2>
            <p class="text-sm text-muted-foreground leading-relaxed">
              Monitor 5-hour and weekly Antigravity limits, per-run tokens, and MongoDB history.
            </p>
          </div>
          <div class="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <Gauge class="size-6" />
          </div>
        </div>
        <div class="flex items-center justify-between border-t px-6 py-3.5 text-sm font-medium text-primary">
          <span>View Quota & History</span>
          <ChevronRight class="size-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </a>

      <a
        v-if="user?.is_admin"
        href="/settings"
        class="group flex flex-col justify-between rounded-3xl bg-card transition-colors hover:bg-card/80 sm:col-span-2"
      >
        <div class="flex items-start justify-between gap-4 p-6">
          <div class="space-y-1.5">
            <h2 class="text-lg font-medium text-foreground">Provider Settings</h2>
            <p class="text-sm text-muted-foreground leading-relaxed">
              Antigravity ACP is active and uses your local personal subscription quota.
            </p>
          </div>
          <div class="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <Settings class="size-6" />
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
