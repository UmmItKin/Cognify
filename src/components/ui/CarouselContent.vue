<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { inject } from "vue"
import { cn } from "@/lib/utils"
import { CAROUSEL_KEY } from "./carousel-context"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()

const ctx = inject(CAROUSEL_KEY)
if (!ctx) throw new Error("CarouselContent must be used within a <Carousel />")
</script>

<template>
  <div :ref="ctx.emblaRef" class="overflow-hidden" data-slot="carousel-content">
    <div :class="cn('flex -ml-4', props.class)">
      <slot />
    </div>
  </div>
</template>
