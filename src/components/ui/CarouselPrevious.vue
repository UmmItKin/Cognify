<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { inject } from "vue"
import { ArrowLeft } from "lucide-vue-next"
import { cn } from "@/lib/utils"
import Button from "./Button.vue"
import { CAROUSEL_KEY } from "./carousel-context"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()

const ctx = inject(CAROUSEL_KEY)
if (!ctx) throw new Error("CarouselPrevious must be used within a <Carousel />")
</script>

<template>
  <Button
    data-slot="carousel-previous"
    variant="outline"
    size="icon"
    :disabled="!ctx.canScrollPrev.value"
    :class="cn('absolute size-8 rounded-full top-1/2 -left-12 -translate-y-1/2', props.class)"
    @click="ctx.scrollPrev()"
  >
    <ArrowLeft />
    <span class="sr-only">Previous slide</span>
  </Button>
</template>
