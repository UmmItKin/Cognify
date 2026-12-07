import { API_BASE_URL as API_URL } from "./base"
import type { TokenUsage } from "./config"

export interface HistoryEntry {
  id: string
  user_id: string
  mode: string
  input_text: string
  output_text: string
  provider: string
  usage?: TokenUsage
  created_at: string
}

function authHeaders(): HeadersInit {
  const token = localStorage.getItem("auth-token")
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function getHistory(limit = 30): Promise<HistoryEntry[]> {
  const response = await fetch(`${API_URL}/api/v1/history?limit=${limit}`, {
    headers: authHeaders(),
  })
  if (!response.ok) {
    throw new Error(await response.text())
  }
  const data = await response.json()
  return data.history ?? []
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/v1/history/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  })
  if (!response.ok) {
    throw new Error(await response.text())
  }
}

export async function clearHistory(): Promise<void> {
  const response = await fetch(`${API_URL}/api/v1/history`, {
    method: "DELETE",
    headers: authHeaders(),
  })
  if (!response.ok) {
    throw new Error(await response.text())
  }
}
