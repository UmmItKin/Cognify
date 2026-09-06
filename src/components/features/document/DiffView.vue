<script setup lang="ts">
import { Languages } from "lucide-vue-next"
import Tooltip from "@/components/ui/Tooltip.vue"
import TooltipTrigger from "@/components/ui/TooltipTrigger.vue"
import TooltipContent from "@/components/ui/TooltipContent.vue"
import type { DocumentResult } from "@/composables/use-document-processor"

const props = defineProps<{ result: DocumentResult }>()

function openTranslate() {
  const url = `https://translate.google.com/?sl=auto&tl=zh-TW&text=${encodeURIComponent(
    props.result.processedText
  )}&op=translate`
  window.open(url, "_blank", "noopener,noreferrer")
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <h3 class="text-lg font-semibold">Transformed Text</h3>
        <Tooltip>
          <TooltipTrigger as-child>
            <button
              class="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
              @click="openTranslate"
            >
              <Languages class="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Open in Google Translate</TooltipContent>
        </Tooltip>
      </div>
      <span class="text-sm text-muted-foreground">
        Changes:
        <span class="font-medium text-primary">
          {{ result.changesCount || result.transformations?.length || 0 }}
        </span>
      </span>
    </div>

    <div class="p-4 rounded-lg border bg-card">
      <p class="preserve-case text-sm leading-relaxed whitespace-pre-wrap">
        {{ result.processedText }}
      </p>
    </div>

    <div v-if="result.transformations?.length" class="space-y-2">
      <h4 class="text-sm font-medium text-muted-foreground">Transformations</h4>
      <div class="flex flex-wrap gap-2">
        <Tooltip v-for="(t, i) in result.transformations" :key="i">
          <TooltipTrigger as-child>
            <span
              class="preserve-case inline-flex items-center gap-1 px-3 py-1.5 rounded-full border bg-muted/50 text-xs cursor-help hover:bg-muted"
            >
              <span class="text-muted-foreground">{{ t.original }}</span>
              <span>→</span>
              <span class="font-medium">{{ t.replacement }}</span>
            </span>
          </TooltipTrigger>
          <TooltipContent class="max-w-xs">{{ t.reason }}</TooltipContent>
        </Tooltip>
      </div>
    </div>

    <div v-if="result.diffSegments?.length" class="p-4 rounded-lg border bg-muted/50">
      <p class="preserve-case text-sm leading-relaxed whitespace-pre-wrap">
        <template v-for="(seg, i) in result.diffSegments" :key="i">
          <span v-if="seg.type === 'unchanged'">{{ seg.text }}</span>
          <span v-else-if="seg.type === 'removed'" class="text-muted-foreground line-through px-0.5">
            {{ seg.text }}
          </span>
          <Tooltip v-else>
            <TooltipTrigger as-child>
              <span class="text-primary font-medium px-0.5 cursor-help">{{ seg.text }}</span>
            </TooltipTrigger>
            <TooltipContent>{{ seg.reason || "Replacement" }}</TooltipContent>
          </Tooltip>
        </template>
      </p>
    </div>
  </div>
</template>
