import { readonly, ref } from "vue"

const progress = ref(0)
const active = ref(false)
const transitioning = ref(true)

let trickle: ReturnType<typeof setInterval> | null = null
let fade: ReturnType<typeof setTimeout> | null = null
let resetTimer: ReturnType<typeof setTimeout> | null = null

function clearTimers() {
  if (trickle) {
    clearInterval(trickle)
    trickle = null
  }
  if (fade) {
    clearTimeout(fade)
    fade = null
  }
  if (resetTimer) {
    clearTimeout(resetTimer)
    resetTimer = null
  }
}

export function useTopLoader() {
  function set(value: number) {
    if (value > progress.value) {
      progress.value = Math.min(value, 99.4)
    }
  }

  function start() {
    clearTimers()
    transitioning.value = true
    active.value = true
    progress.value = 8
    trickle = setInterval(() => {
      const step = (100 - progress.value) * 0.08 * Math.random()
      progress.value = Math.min(progress.value + step, 99.4)
    }, 250)
  }

  function done() {
    if (!active.value && progress.value === 0) return
    clearTimers()
    progress.value = 100
    fade = setTimeout(() => {
      active.value = false
      resetTimer = setTimeout(() => {
        transitioning.value = false
        progress.value = 0
      }, 400)
    }, 300)
  }

  return {
    progress: readonly(progress),
    active: readonly(active),
    transitioning: readonly(transitioning),
    start,
    set,
    done,
  }
}
