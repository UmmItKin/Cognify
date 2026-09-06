<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { Separator } from "reka-ui"
import { cn } from "@/lib/utils"

// Only FieldSeparator uses this, and always horizontal + decorative.
const props = defineProps<{ class?: HTMLAttributes["class"] }>()
</script>

<template>
  <Separator
    data-slot="separator"
    orientation="horizontal"
    decorative
    :class="cn('bg-border shrink-0 h-px w-full', props.class)"
  />
</template>
