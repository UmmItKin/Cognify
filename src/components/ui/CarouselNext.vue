<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { inject } from "vue"
import { ArrowRight } from "lucide-vue-next"
import { cn } from "@/lib/utils"
import Button from "./Button.vue"
import { CAROUSEL_KEY } from "./carousel-context"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()

const ctx = inject(CAROUSEL_KEY)
if (!ctx) throw new Error("CarouselNext must be used within a <Carousel />")
</script>

<template>
  <Button
    data-slot="carousel-next"
    variant="outline"
    size="icon"
    :disabled="!ctx.canScrollNext.value"
    :class="cn('absolute size-8 rounded-full top-1/2 -right-12 -translate-y-1/2', props.class)"
    @click="ctx.scrollNext()"
  >
    <ArrowRight />
    <span class="sr-only">Next slide</span>
  </Button>
</template>
