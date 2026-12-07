import { createApp } from "vue"
import "virtual:uno.css"
import "@/styles/global.css"
import App from "./App.vue"

const ZOOM_KEY = "cognify-zoom"
const MIN_ZOOM = 0.5
const MAX_ZOOM = 2.0
const STEP = 0.1

function applyZoom(value: number) {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 10) / 10))
  document.documentElement.style.zoom = String(clamped)
  document.documentElement.style.setProperty("--app-zoom", String(clamped))
  localStorage.setItem(ZOOM_KEY, String(clamped))
  return clamped
}

let zoom = applyZoom(Number(localStorage.getItem(ZOOM_KEY)) || 1)

window.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return

  if (e.key === "+" || e.key === "=" || e.code === "Equal" || e.code === "NumpadAdd") {
    e.preventDefault()
    zoom = applyZoom(zoom + STEP)
  } else if (e.key === "-" || e.key === "_" || e.code === "Minus" || e.code === "NumpadSubtract") {
    e.preventDefault()
    zoom = applyZoom(zoom - STEP)
  } else if (e.key === "0" || e.key === ")" || e.code === "Digit0" || e.code === "Numpad0") {
    e.preventDefault()
    zoom = applyZoom(1)
  }
})

createApp(App).mount("#app")
