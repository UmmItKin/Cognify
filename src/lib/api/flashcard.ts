/**
 * Flashcard API Client
 * Connects to Go backend for flashcard storage
 */

import { getAuthToken } from "./auth"

const API_BASE_URL = import.meta.env.PUBLIC_API_URL || "http://localhost:8081"

export interface Flashcard {
  id: string
  set_id: string
  front: string
  back: string
  hint?: string
  category?: string
  order_index: number
  created_at: string
}

export interface FlashcardSet {
  id: string
  user_id: string
  title: string
  source_type?: string
  source_name?: string
  difficulty?: string
  total_cards: number
  created_at: string
  flashcards?: Flashcard[]
}

export interface FlashcardSetListResponse {
  sets: FlashcardSet[]
  total: number
  limit: number
  offset: number
}

export interface CreateFlashcardSetRequest {
  title: string
  source_type?: string
  source_name?: string
  difficulty?: string
  flashcards: {
    front: string
    back: string
    hint?: string
    category?: string
  }[]
}

/**
 * Make authenticated API request
 */
async function flashcardFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const token = getAuthToken()
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...options.headers,
  }

  if (token) {
    ;(headers as Record<string, string>)["Authorization"] = `Bearer ${token}`
  }

  return fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  })
}

/**
 * Create a new flashcard set
 */
export async function createFlashcardSet(
  data: CreateFlashcardSetRequest
): Promise<FlashcardSet> {
  const response = await flashcardFetch("/api/v1/flashcards", {
    method: "POST",
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || "Failed to create flashcard set")
  }

  return result.set
}

/**
 * Get all flashcard sets for the current user
 */
export async function getFlashcardSets(
  limit = 20,
  offset = 0
): Promise<FlashcardSetListResponse> {
  const response = await flashcardFetch(
    `/api/v1/flashcards?limit=${limit}&offset=${offset}`
  )

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || "Failed to fetch flashcard sets")
  }

  return result
}

/**
 * Get a single flashcard set with all cards
 */
export async function getFlashcardSet(setId: string): Promise<FlashcardSet> {
  const response = await flashcardFetch(`/api/v1/flashcards/${setId}`)

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || "Failed to fetch flashcard set")
  }

  return result.set
}

/**
 * Update a flashcard set's metadata
 */
export async function updateFlashcardSet(
  setId: string,
  data: { title: string; difficulty?: string }
): Promise<void> {
  const response = await flashcardFetch(`/api/v1/flashcards/${setId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || "Failed to update flashcard set")
  }
}

/**
 * Delete a flashcard set
 */
export async function deleteFlashcardSet(setId: string): Promise<void> {
  const response = await flashcardFetch(`/api/v1/flashcards/${setId}`, {
    method: "DELETE",
  })

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || "Failed to delete flashcard set")
  }
}

/**
 * Add a card to a set
 */
export async function addCard(
  setId: string,
  card: { front: string; back: string; hint?: string; category?: string }
): Promise<Flashcard> {
  const response = await flashcardFetch(`/api/v1/flashcards/${setId}/cards`, {
    method: "POST",
    body: JSON.stringify(card),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || "Failed to add card")
  }

  return result.card
}

/**
 * Update a card
 */
export async function updateCard(
  setId: string,
  cardId: string,
  card: { front: string; back: string; hint?: string; category?: string }
): Promise<void> {
  const response = await flashcardFetch(
    `/api/v1/flashcards/${setId}/cards/${cardId}`,
    {
      method: "PUT",
      body: JSON.stringify(card),
    }
  )

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || "Failed to update card")
  }
}

/**
 * Delete a card
 */
export async function deleteCard(setId: string, cardId: string): Promise<void> {
  const response = await flashcardFetch(
    `/api/v1/flashcards/${setId}/cards/${cardId}`,
    {
      method: "DELETE",
    }
  )

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || "Failed to delete card")
  }
}
