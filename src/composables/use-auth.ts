import { computed, readonly, ref } from "vue"
import {
  type User,
  getStoredUser,
  getAuthToken,
  login as apiLogin,
  register as apiRegister,
  logout as apiLogout,
  getCurrentUser,
} from "@/lib/api/auth"

/**
 * Replaces the React AuthProvider + useAuth context pair.
 *
 * This is a module-level singleton rather than a provide/inject pair on
 * purpose. Astro mounts each feature as its own island, so a Vue app instance
 * per island; a provided value would have to be re-provided in every one, which
 * is exactly why the React version needed AuthWrappers.tsx. Module state is
 * shared across islands in the same bundle, so one import is enough.
 */

const user = ref<User | null>(null)
const isLoading = ref(true)
let initialised = false

async function init() {
  if (initialised) return
  initialised = true

  const token = getAuthToken()
  if (!token) {
    isLoading.value = false
    return
  }

  try {
    user.value = await getCurrentUser()
  } catch {
    // Token expired or invalid: fall back to the cached user if we have one,
    // otherwise clear it out.
    const stored = getStoredUser()
    if (stored) {
      user.value = stored
    } else {
      apiLogout()
    }
  } finally {
    isLoading.value = false
  }
}

export function useAuth() {
  // Safe to call from every component: init() is idempotent, and it must not
  // run during SSR because it reads localStorage.
  if (typeof window !== "undefined") void init()

  return {
    user: readonly(user),
    isLoading: readonly(isLoading),
    isAuthenticated: computed(() => user.value !== null),

    async login(email: string, password: string) {
      const { user: u } = await apiLogin(email, password)
      user.value = u
    },

    async register(email: string, password: string, inviteCode: string, name?: string) {
      const { user: u } = await apiRegister(email, password, inviteCode, name)
      user.value = u
    },

    logout() {
      apiLogout()
      user.value = null
    },

    async refreshUser() {
      try {
        user.value = await getCurrentUser()
      } catch {
        apiLogout()
        user.value = null
      }
    },
  }
}
