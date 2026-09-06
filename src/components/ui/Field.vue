<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "@/lib/utils"
import { fieldVariants, type FieldVariants } from "./field-variants"

const props = withDefaults(
  defineProps<{
    orientation?: FieldVariants["orientation"]
    class?: HTMLAttributes["class"]
  }>(),
  { orientation: "vertical" }
)
</script>

<template>
  <div
    role="group"
    data-slot="field"
    :data-orientation="orientation"
    :class="cn(fieldVariants({ orientation }), props.class)"
  >
    <slot />
  </div>
</template>
