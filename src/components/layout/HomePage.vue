<script setup lang="ts">
import Button from "@/components/ui/Button.vue"
import { FileText, Gauge, History } from "lucide-vue-next"

const features = [
  {
    icon: FileText,
    title: "Document Modes",
    description:
      "Humanize, fix grammar, shorten, academic polish, or organize brain dumps with diff tracking.",
  },
  {
    icon: Gauge,
    title: "Live ACP Progress & Quota",
    description:
      "Watch Antigravity ACP stages stream in real time alongside per-run tokens and 5-hour/weekly quota.",
  },
  {
    icon: History,
    title: "MongoDB History",
    description:
      "Every processed document and its token usage is saved locally so you can restore past runs anytime.",
  },
]
</script>

<template>
  <div class="flex flex-col items-center py-10 sm:py-16 gap-12">
    <div class="text-center space-y-5 max-w-2xl">
      <h1 class="text-4xl sm:text-5xl font-semibold tracking-tight text-foreground">
        Cognify
      </h1>
      <p class="text-lg text-muted-foreground">
        Local AI writing workspace powered by Antigravity ACP and MongoDB.
      </p>
      <div class="flex items-center justify-center gap-3 pt-2">
        <Button as-child size="lg">
          <a href="/document">Open Document Tools</a>
        </Button>
      </div>
    </div>

    <div class="grid w-full gap-4 sm:grid-cols-3">
      <div
        v-for="f in features"
        :key="f.title"
        class="rounded-xl border bg-card p-6 space-y-2.5"
      >
        <div class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <component :is="f.icon" class="size-4" />
        </div>
        <h2 class="text-base font-semibold text-foreground">{{ f.title }}</h2>
        <p class="text-sm text-muted-foreground leading-relaxed">{{ f.description }}</p>
      </div>
    </div>
  </div>
</template>
