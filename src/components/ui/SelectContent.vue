<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { computed } from "vue"
import {
  SelectContent,
  type SelectContentEmits,
  type SelectContentProps,
  SelectPortal,
  SelectViewport,
  useForwardPropsEmits,
} from "reka-ui"
import { cn } from "@/lib/utils"
import SelectScrollUpButton from "./SelectScrollUpButton.vue"
import SelectScrollDownButton from "./SelectScrollDownButton.vue"

const props = withDefaults(
  defineProps<SelectContentProps & { class?: HTMLAttributes["class"] }>(),
  { position: "popper", align: "center" }
)
const emits = defineEmits<SelectContentEmits>()

/* reka-ui publishes its measured popper values under --reka-*, where Radix
   used --radix-*. Getting this wrong silently drops the height cap. */
const base =
  "bg-card text-foreground relative z-50 max-h-72 min-w-[12rem] origin-[var(--reka-select-content-transform-origin)] overflow-x-hidden overflow-y-auto rounded-2xl shadow-xl"

const popperShift =
  "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1"

const viewportPopper = "w-full min-w-[var(--reka-select-trigger-width)] scroll-my-1"

const delegated = computed(() => {
  const { class: _, ...rest } = props
  return rest
})
const forwarded = useForwardPropsEmits(delegated, emits)
</script>

<template>
  <SelectPortal>
    <SelectContent
      data-slot="select-content"
      v-bind="forwarded"
      :class="cn(base, position === 'popper' && popperShift, props.class)"
    >
      <SelectScrollUpButton />
      <SelectViewport :class="cn('p-1', position === 'popper' && viewportPopper)">
        <slot />
      </SelectViewport>
      <SelectScrollDownButton />
    </SelectContent>
  </SelectPortal>
</template>
