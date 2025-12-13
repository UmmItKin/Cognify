/**
 * Cheatsheet API Client
 * Connects to Go backend for cheatsheet storage and retrieval
 */

import { getAuthToken } from "./auth"

const API_BASE_URL = import.meta.env.PUBLIC_API_URL || "http://localhost:8081"

export interface CheatsheetExample {
  title: string
  content: string
}

export interface CheatsheetKeyTerm {
  term: string
  definition?: string
}

export interface CheatsheetSubsection {
  id: string
  title: string
  content: string
  keyTerms?: string[]
  memoryAid?: string
  examples?: CheatsheetExample[]
}

export interface CheatsheetSection {
  id: string
  title: string
  subsections: CheatsheetSubsection[]
}

export interface CheatsheetQuickReference {
  formulas?: string[]
  definitions?: string[]
  mnemonics?: string[]
}

export interface CheatsheetData {
  id: string
  user_id: string
  title: string
  subject?: string
  source_type?: string
  source_name?: string
  content: {
    sections: CheatsheetSection[]
    quickReference?: CheatsheetQuickReference
  }
  created_at: string
  updated_at: string
}

export interface CheatsheetListResponse {
  cheatsheets: CheatsheetData[]
  total: number
  limit: number
  offset: number
}

export interface CreateCheatsheetRequest {
  title: string
  subject?: string
  source_type?: string
  source_name?: string
  content: {
    sections: CheatsheetSection[]
    quickReference?: CheatsheetQuickReference
  }
}

export interface UpdateCheatsheetRequest {
  title?: string
  subject?: string
  content?: {
    sections: CheatsheetSection[]
    quickReference?: CheatsheetQuickReference
  }
}

// Get list of user's cheatsheets
export async function getCheatsheets(limit: number = 50, offset: number = 0): Promise<CheatsheetListResponse> {
  const token = getAuthToken()
  if (!token) {
    throw new Error("Not authenticated")
  }

  const response = await fetch(`${API_BASE_URL}/api/v1/cheatsheets?limit=${limit}&offset=${offset}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    const data = await response.json()
    throw new Error(typeof data.error === 'string' ? data.error : data.message || "Failed to get cheatsheets")
  }

  return response.json()
}

// Get single cheatsheet
export async function getCheatsheet(id: string): Promise<CheatsheetData> {
  const token = getAuthToken()
  if (!token) {
    throw new Error("Not authenticated")
  }

  const response = await fetch(`${API_BASE_URL}/api/v1/cheatsheets/${id}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    const data = await response.json()
    throw new Error(typeof data.error === 'string' ? data.error : data.message || "Failed to get cheatsheet")
  }

  return response.json()
}

// Create new cheatsheet
export async function createCheatsheet(request: CreateCheatsheetRequest): Promise<CheatsheetData> {
  const token = getAuthToken()
  if (!token) {
    throw new Error("Not authenticated")
  }

  const response = await fetch(`${API_BASE_URL}/api/v1/cheatsheets`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(request),
  })

  if (!response.ok) {
    const data = await response.json()
    throw new Error(typeof data.error === 'string' ? data.error : data.message || "Failed to create cheatsheet")
  }

  return response.json()
}

// Update cheatsheet
export async function updateCheatsheet(id: string, request: UpdateCheatsheetRequest): Promise<CheatsheetData> {
  const token = getAuthToken()
  if (!token) {
    throw new Error("Not authenticated")
  }

  const response = await fetch(`${API_BASE_URL}/api/v1/cheatsheets/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(request),
  })

  if (!response.ok) {
    const data = await response.json()
    throw new Error(typeof data.error === 'string' ? data.error : data.message || "Failed to update cheatsheet")
  }

  return response.json()
}

// Delete cheatsheet
export async function deleteCheatsheet(id: string): Promise<void> {
  const token = getAuthToken()
  if (!token) {
    throw new Error("Not authenticated")
  }

  const response = await fetch(`${API_BASE_URL}/api/v1/cheatsheets/${id}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    const data = await response.json()
    throw new Error(typeof data.error === 'string' ? data.error : data.message || "Failed to delete cheatsheet")
  }
}
