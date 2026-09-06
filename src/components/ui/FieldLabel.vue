<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "@/lib/utils"
import Label from "./Label.vue"

const props = defineProps<{ for?: string; class?: HTMLAttributes["class"] }>()

const base = [
  "group/field-label peer/field-label flex w-fit gap-2 leading-snug group-data-[disabled=true]/field:opacity-50",
  "has-[>[data-slot=field]]:w-full has-[>[data-slot=field]]:flex-col has-[>[data-slot=field]]:rounded-md has-[>[data-slot=field]]:border [&>[data-slot=field]]:p-4",
  "has-data-[state=checked]:bg-primary/5 has-data-[state=checked]:border-primary dark:has-data-[state=checked]:bg-primary/10",
].join(" ")
</script>

<template>
  <Label data-slot="field-label" :for="props.for" :class="cn(base, props.class)">
    <slot />
  </Label>
</template>
