<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "@/lib/utils"

/**
 * Ported from the React field.tsx. Only the five parts the auth forms use were
 * carried over; FieldSet, FieldLegend, FieldContent, FieldTitle and FieldError
 * had no callers.
 *
 * The React version also had horizontal and responsive orientations behind a
 * cva. No call site ever set `orientation`, so only the vertical form remains.
 */
const props = defineProps<{ class?: HTMLAttributes["class"] }>()

const base = "group/field flex w-full gap-3 flex-col [&>*]:w-full [&>.sr-only]:w-auto data-[invalid=true]:text-destructive"
</script>

<template>
  <div role="group" data-slot="field" data-orientation="vertical" :class="cn(base, props.class)">
    <slot />
  </div>
</template>
