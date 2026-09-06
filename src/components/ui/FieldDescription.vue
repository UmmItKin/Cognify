<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "@/lib/utils"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()

const base = [
  "text-muted-foreground text-sm leading-normal font-normal group-has-[[data-orientation=horizontal]]/field:text-balance",
  "last:mt-0 [[data-variant=legend]+&]:-mt-1.5",
  "[&>a:hover]:text-primary [&>a]:underline [&>a]:underline-offset-4",
].join(" ")
</script>

<template>
  <p data-slot="field-description" :class="cn(base, props.class)">
    <slot />
  </p>
</template>
