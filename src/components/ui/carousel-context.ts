import type { InjectionKey, Ref } from "vue"
import type { EmblaCarouselType } from "embla-carousel"

/**
 * Replaces the React CarouselContext. Only the horizontal, plugin-less surface
 * the app actually uses is carried over — the React version's `opts`,
 * `plugins`, `setApi` and vertical axis had no callers.
 */
export interface CarouselContext {
  emblaRef: Ref<HTMLElement | undefined>
  api: Ref<EmblaCarouselType | undefined>
  scrollPrev: () => void
  scrollNext: () => void
  canScrollPrev: Ref<boolean>
  canScrollNext: Ref<boolean>
}

export const CAROUSEL_KEY: InjectionKey<CarouselContext> = Symbol("carousel")
