/**
 * Admin API Client
 * Connects to Go backend for admin operations
 */

import { getAuthToken } from "./auth"

const API_BASE_URL = import.meta.env.PUBLIC_API_URL || "http://localhost:8081"

export interface AdminStats {
  total_users: number
  total_flashcard_sets: number
  total_cards: number
  users_today: number
  users_this_week: number
  users_this_month: number
}

export interface UserSummary {
  id: string
  email: string
  display_name: string
  created_at: string
  flashcard_sets: number
  total_cards: number
}

export interface UsersListResponse {
  users: UserSummary[]
  total: number
  limit: number
  offset: number
}

/**
 * Make authenticated admin API request
 */
async function adminFetch(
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
 * Get admin dashboard statistics
 */
export async function getAdminStats(): Promise<AdminStats> {
  const response = await adminFetch("/api/v1/admin/stats")
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || result.message || "Failed to fetch stats")
  }

  return result.stats
}

/**
 * Get list of all users (admin only)
 */
export async function getAdminUsers(
  limit = 20,
  offset = 0
): Promise<UsersListResponse> {
  const response = await adminFetch(
    `/api/v1/admin/users?limit=${limit}&offset=${offset}`
  )
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || result.message || "Failed to fetch users")
  }

  return result
}

/**
 * Delete a user (admin only)
 */
export async function deleteAdminUser(userId: string): Promise<void> {
  const response = await adminFetch(`/api/v1/admin/users/${userId}`, {
    method: "DELETE",
  })

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || result.message || "Failed to delete user")
  }
}
