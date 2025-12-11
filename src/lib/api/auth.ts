/**
 * Authentication API Client
 * Connects to Go backend for user authentication
 */

const API_BASE_URL = import.meta.env.PUBLIC_API_URL || "http://localhost:8081"

export interface User {
  id: string
  email: string
  display_name: string
  is_admin: boolean
  is_super_admin: boolean
  created_at: string
}

export interface AuthResponse {
  token: string
  user: User
}

export interface ApiError {
  error: boolean
  message: string
}

// Storage keys
const TOKEN_KEY = "auth-token"
const USER_KEY = "auth-user"

/**
 * Get stored auth token
 */
export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null
  return localStorage.getItem(TOKEN_KEY)
}

/**
 * Get stored user
 */
export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null
  const user = localStorage.getItem(USER_KEY)
  return user ? JSON.parse(user) : null
}

/**
 * Store auth data
 */
function storeAuth(token: string, user: User): void {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

/**
 * Clear auth data
 */
export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

/**
 * Check if user is authenticated
 */
export function isAuthenticated(): boolean {
  return !!getAuthToken()
}

/**
 * Make authenticated API request
 */
async function authFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const token = getAuthToken()
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...options.headers,
  }
  
  if (token) {
    (headers as Record<string, string>)["Authorization"] = `Bearer ${token}`
  }
  
  return fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  })
}

/**
 * Register a new user
 */
export async function register(
  email: string,
  password: string,
  inviteCode: string,
  name?: string
): Promise<AuthResponse> {
  const response = await authFetch("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ 
      email, 
      password, 
      invite_code: inviteCode,
      display_name: name 
    }),
  })
  
  const data = await response.json()
  
  if (!response.ok) {
    throw new Error((data as ApiError).message || "Registration failed")
  }
  
  const authData = data as AuthResponse
  storeAuth(authData.token, authData.user)
  return authData
}

/**
 * Login user
 */
export async function login(
  email: string,
  password: string
): Promise<AuthResponse> {
  const response = await authFetch("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  })
  
  const data = await response.json()
  
  if (!response.ok) {
    throw new Error((data as ApiError).message || "Login failed")
  }
  
  const authData = data as AuthResponse
  storeAuth(authData.token, authData.user)
  return authData
}

/**
 * Get current user
 */
export async function getCurrentUser(): Promise<User> {
  const response = await authFetch("/api/v1/auth/me")
  
  const data = await response.json()
  
  if (!response.ok) {
    throw new Error((data as ApiError).message || "Failed to get user")
  }
  
  return (data as { user: User }).user
}

/**
 * Update user profile
 */
export async function updateProfile(
  displayName: string
): Promise<User> {
  const response = await authFetch("/api/v1/auth/profile", {
    method: "PUT",
    body: JSON.stringify({ display_name: displayName }),
  })
  
  const data = await response.json()
  
  if (!response.ok) {
    throw new Error((data as ApiError).message || "Failed to update profile")
  }
  
  const user = (data as { user: User }).user
  // Update stored user
  const token = getAuthToken()
  if (token) {
    storeAuth(token, user)
  }
  return user
}

/**
 * Change password
 */
export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const response = await authFetch("/api/v1/auth/password", {
    method: "PUT",
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  })
  
  if (!response.ok) {
    const data = await response.json()
    throw new Error((data as ApiError).message || "Failed to change password")
  }
}

/**
 * Logout - clear local storage
 */
export function logout(): void {
  clearAuth()
}
