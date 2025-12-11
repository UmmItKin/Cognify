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
  is_admin: boolean
  is_super_admin: boolean
  promoted_by: string | null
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

/**
 * Update a user's admin status (admin only)
 */
export async function updateUserAdmin(userId: string, isAdmin: boolean): Promise<void> {
  const response = await adminFetch(`/api/v1/admin/users/${userId}/admin`, {
    method: "PUT",
    body: JSON.stringify({ is_admin: isAdmin }),
  })

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || result.message || "Failed to update user admin status")
  }
}

// ==================== Invite Code API ====================

export interface InviteCode {
  id: string
  code_hint: string  // e.g., "WEL***"
  description: string
  max_uses: number
  current_uses: number
  is_active: boolean
  created_at: string
}

export interface InviteCodeWithCode extends InviteCode {
  code: string
}

export interface InviteCodesListResponse {
  invite_codes: InviteCode[]
  total: number
  limit: number
  offset: number
}

/**
 * Get all invite codes (admin only)
 */
export async function getInviteCodes(
  limit = 20,
  offset = 0
): Promise<InviteCodesListResponse> {
  const response = await adminFetch(
    `/api/v1/admin/invite-codes?limit=${limit}&offset=${offset}`
  )
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || result.message || "Failed to fetch invite codes")
  }

  return result
}

/**
 * Create a new invite code (admin only)
 */
export async function createInviteCode(
  code: string,
  description: string,
  maxUses: number
): Promise<InviteCodeWithCode> {
  const response = await adminFetch("/api/v1/admin/invite-codes", {
    method: "POST",
    body: JSON.stringify({
      code,
      description,
      max_uses: maxUses,
    }),
  })
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || result.message || "Failed to create invite code")
  }

  return result.invite_code
}

/**
 * Update an invite code (admin only)
 */
export async function updateInviteCode(
  id: string,
  updates: {
    code?: string
    description?: string
    max_uses?: number
    is_active?: boolean
  }
): Promise<InviteCode> {
  const response = await adminFetch(`/api/v1/admin/invite-codes/${id}`, {
    method: "PUT",
    body: JSON.stringify(updates),
  })
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || result.message || "Failed to update invite code")
  }

  return result.invite_code
}

/**
 * Delete an invite code (admin only)
 */
export async function deleteInviteCode(id: string): Promise<void> {
  const response = await adminFetch(`/api/v1/admin/invite-codes/${id}`, {
    method: "DELETE",
  })

  if (!response.ok) {
    const result = await response.json()
    throw new Error(result.error || result.message || "Failed to delete invite code")
  }
}
