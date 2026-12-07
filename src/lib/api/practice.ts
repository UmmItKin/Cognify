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

interface WailsPracticeApp {
  GetWorkspace(): Promise<PracticeWorkspacePayload>
  SaveWorkspace(payload: PracticeWorkspacePayload): Promise<void>
}

function wailsApp(): WailsPracticeApp {
  const app = (window as unknown as { go?: { main?: { App?: WailsPracticeApp } } }).go?.main?.App
  if (!app) throw new Error("Desktop backend is not ready")
  return app
}

export async function getPracticeWorkspace(): Promise<PracticeWorkspacePayload> {
  return wailsApp().GetWorkspace()
}

export async function savePracticeWorkspace(payload: PracticeWorkspacePayload): Promise<void> {
  await wailsApp().SaveWorkspace(payload)
}
