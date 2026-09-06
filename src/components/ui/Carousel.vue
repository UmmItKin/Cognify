<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { onUnmounted, provide, ref, watch } from "vue"
import useEmblaCarousel from "embla-carousel-vue"
import { cn } from "@/lib/utils"
import { CAROUSEL_KEY } from "./carousel-context"

const props = defineProps<{ class?: HTMLAttributes["class"] }>()

const [emblaRef, emblaApi] = useEmblaCarousel({ axis: "x" })

const canScrollPrev = ref(false)
const canScrollNext = ref(false)

function sync() {
  const api = emblaApi.value
  if (!api) return
  canScrollPrev.value = api.canScrollPrev()
  canScrollNext.value = api.canScrollNext()
}

watch(emblaApi, (api, _old, onCleanup) => {
  if (!api) return
  sync()
  api.on("reInit", sync)
  api.on("select", sync)
  onCleanup(() => {
    api.off("reInit", sync)
    api.off("select", sync)
  })
})

onUnmounted(() => {
  emblaApi.value?.off("select", sync)
  emblaApi.value?.off("reInit", sync)
})

const scrollPrev = () => emblaApi.value?.scrollPrev()
const scrollNext = () => emblaApi.value?.scrollNext()

provide(CAROUSEL_KEY, {
  emblaRef,
  api: emblaApi,
  scrollPrev,
  scrollNext,
  canScrollPrev,
  canScrollNext,
})

function onKeydown(e: KeyboardEvent) {
  // Matches the React version: arrow keys drive the carousel, but not while
  // the user is typing in a field inside it.
  const t = e.target as HTMLElement
  if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) return
  if (e.key === "ArrowLeft") {
    e.preventDefault()
    scrollPrev()
  } else if (e.key === "ArrowRight") {
    e.preventDefault()
    scrollNext()
  }
}
</script>

<template>
  <div
    role="region"
    aria-roledescription="carousel"
    data-slot="carousel"
    :class="cn('relative', props.class)"
    @keydown.capture="onKeydown"
  >
    <slot />
  </div>
</template>
