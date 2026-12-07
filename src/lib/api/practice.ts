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

export interface NotebookSummary {
  id: string
  title: string
  source_count: number
  message_count: number
  updated_at: string
}

interface WailsPracticeApp {
  ListNotebooks(): Promise<NotebookSummary[]>
  CreateNotebook(title: string): Promise<string>
  RenameNotebook(id: string, title: string): Promise<void>
  DeleteNotebook(id: string): Promise<void>
  GetWorkspace(id: string): Promise<PracticeWorkspacePayload>
  SaveWorkspace(id: string, payload: PracticeWorkspacePayload): Promise<void>
}

function wailsApp(): WailsPracticeApp {
  const app = (window as unknown as { go?: { main?: { App?: WailsPracticeApp } } }).go?.main?.App
  if (!app) throw new Error("Desktop backend is not ready")
  return app
}

export async function listNotebooks(): Promise<NotebookSummary[]> {
  return (await wailsApp().ListNotebooks()) ?? []
}

export async function createNotebook(title: string): Promise<string> {
  return wailsApp().CreateNotebook(title)
}

export async function renameNotebook(id: string, title: string): Promise<void> {
  await wailsApp().RenameNotebook(id, title)
}

export async function deleteNotebook(id: string): Promise<void> {
  await wailsApp().DeleteNotebook(id)
}

export async function getPracticeWorkspace(id: string): Promise<PracticeWorkspacePayload> {
  return wailsApp().GetWorkspace(id)
}

export async function savePracticeWorkspace(
  id: string,
  payload: PracticeWorkspacePayload
): Promise<void> {
  await wailsApp().SaveWorkspace(id, payload)
}
