import type { TokenUsage } from "./config"

export interface HistoryEntry {
  id: string
  mode: string
  input_text: string
  output_text: string
  usage?: TokenUsage
  created_at: string
}

interface WailsHistoryApp {
  ListHistory(limit: number): Promise<HistoryEntry[]>
  DeleteHistory(id: string): Promise<void>
  ClearHistory(): Promise<void>
}

function wailsApp(): WailsHistoryApp {
  const app = (window as unknown as { go?: { main?: { App?: WailsHistoryApp } } }).go?.main?.App
  if (!app) throw new Error("Desktop backend is not ready")
  return app
}

export async function getHistory(limit = 30): Promise<HistoryEntry[]> {
  return (await wailsApp().ListHistory(limit)) ?? []
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  await wailsApp().DeleteHistory(id)
}

export async function clearHistory(): Promise<void> {
  await wailsApp().ClearHistory()
}
