export enum Role {
  USER = "user",
  MODEL = "model",
  SYSTEM = "system",
}

export interface ChatMessage {
  id: string
  role: Role
  text: string
  isFinal: boolean // For streaming transcripts
  timestamp: Date
}

export interface LiveStatus {
  isConnected: boolean
  isConnecting: boolean
  error: string | null
}
