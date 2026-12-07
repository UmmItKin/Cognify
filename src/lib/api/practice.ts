import { API_BASE_URL as API_URL } from "./base"

export interface PracticeSourcePayload {
  id: string
  name: string
  content: string
  selected: boolean
}

export interface PracticeMessagePayload {
  role: "user" | "assistant"
  content: string
}

export interface PracticeWorkspacePayload {
  sources: PracticeSourcePayload[]
  messages: PracticeMessagePayload[]
  selected_lang: string
  code: string
  guide_count: number
}

function authHeaders(): HeadersInit {
  const token = localStorage.getItem("auth-token")
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function getPracticeWorkspace(): Promise<PracticeWorkspacePayload> {
  const response = await fetch(`${API_URL}/api/v1/practice/workspace`, {
    headers: authHeaders(),
  })
  if (!response.ok) {
    throw new Error(await response.text())
  }
  return response.json()
}

export async function savePracticeWorkspace(payload: PracticeWorkspacePayload): Promise<void> {
  const response = await fetch(`${API_URL}/api/v1/practice/workspace`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    throw new Error(await response.text())
  }
}
