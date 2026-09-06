<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import {
  ChevronUp,
  CreditCard,
  LogOut,
  PanelLeft,
  Settings,
  Shield,
  UserRound,
} from "lucide-vue-next"
import { Toaster } from "vue-sonner"
import "vue-sonner/style.css"
import { cn } from "@/lib/utils"
import { useAuth } from "@/composables/use-auth"
import { menuGroups, getPageTitle } from "@/config/menu"
import Button from "@/components/ui/Button.vue"
import Footer from "@/components/layout/Footer.vue"

/**
 * Replaces Shell.tsx plus sidebar.tsx.
 *
 * sidebar.tsx exported 17 components, all one-line wrappers around a div, and
 * Shell was its only consumer. They are inlined here rather than ported: the
 * shadcn-style split bought nothing at one call site and cost ~340 lines.
 */

const props = withDefaults(defineProps<{ currentPath?: string }>(), {
  currentPath: "/",
})

const { user, isAuthenticated, logout } = useAuth()

const sidebarOpen = ref(false)
const userMenuOpen = ref(false)

const title = computed(() => getPageTitle(props.currentPath))

const displayName = computed(() => user.value?.display_name || user.value?.email || "")

const initials = computed(() =>
  displayName.value
    .split(/[\s@]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("")
)

function closeSidebar() {
  sidebarOpen.value = false
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "b" && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    sidebarOpen.value = !sidebarOpen.value
    return
  }
  if (e.key === "Escape") {
    if (userMenuOpen.value) userMenuOpen.value = false
    else if (sidebarOpen.value) sidebarOpen.value = false
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown))
onUnmounted(() => window.removeEventListener("keydown", onKeydown))

function handleLogout() {
  userMenuOpen.value = false
  logout()
  window.location.href = "/"
}

// Shared by every nav link in the sidebar.
const linkClass = (active: boolean) =>
  cn(
    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
    "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
    active && "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
  )
</script>

<template>
  <div class="flex min-h-screen w-full">
    <!-- Backdrop -->
    <div
      v-if="sidebarOpen"
      class="fixed inset-0 z-40 bg-black/50"
      @click="closeSidebar"
    />

    <!-- Sidebar panel -->
    <div
      :class="
        cn(
          'fixed inset-y-0 left-0 z-50 flex h-full w-64 flex-col bg-sidebar text-sidebar-foreground shadow-xl transition-transform duration-300 ease-in-out',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )
      "
    >
      <div class="flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
        <a
          href="/"
          class="block px-4 py-4 border-b border-border hover:bg-accent transition-colors"
        >
          <h2 class="text-lg font-bold">Cognify</h2>
        </a>

        <div v-for="(group, i) in menuGroups" :key="group.label || 'main'">
          <div v-if="i > 0" class="mx-2 my-2 h-px bg-border" />
          <div class="flex flex-col gap-1 px-2 py-2">
            <div
              v-if="group.label"
              class="px-2 py-1.5 text-xs font-medium text-muted-foreground"
            >
              {{ group.label }}
            </div>
            <ul class="flex flex-col gap-0.5">
              <li v-for="item in group.items" :key="item.id" class="list-none">
                <a
                  :href="item.href"
                  :class="linkClass(currentPath === item.href)"
                  @click="closeSidebar"
                >
                  <component :is="item.icon" class="size-4" />
                  <span>{{ item.title }}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Footer: user menu when signed in, login link otherwise -->
      <div v-if="isAuthenticated && user" class="relative mt-auto flex flex-col gap-2 p-2">
        <div
          class="fixed inset-0 z-40 transition-opacity duration-150"
          :class="userMenuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'"
          @click="userMenuOpen = false"
        />
        <div
          :class="
            cn(
              'absolute bottom-full left-2 right-2 z-50 mb-2 origin-bottom rounded-lg border bg-card p-1 shadow-lg transition-[opacity,transform] duration-150 ease-out',
              userMenuOpen ? 'scale-100 opacity-100' : 'pointer-events-none scale-95 opacity-0'
            )
          "
        >
          <ul class="flex flex-col gap-0.5">
            <template v-if="user.is_admin">
              <li class="list-none">
                <a
                  href="/settings"
                  :class="linkClass(currentPath === '/settings')"
                  @click="userMenuOpen = false"
                >
                  <Settings class="h-4 w-4" />
                  <span>Settings</span>
                </a>
              </li>
              <li class="list-none">
                <a
                  href="/admin"
                  :class="linkClass(currentPath === '/admin')"
                  @click="userMenuOpen = false"
                >
                  <Shield class="h-4 w-4" />
                  <span>Admin Dashboard</span>
                </a>
              </li>
            </template>
            <li class="list-none">
              <a href="/pricing" :class="linkClass(false)" @click="userMenuOpen = false">
                <CreditCard class="h-4 w-4" />
                <span>Pricing</span>
              </a>
            </li>
            <li class="list-none">
              <div class="mx-2 my-2 h-px bg-border" />
            </li>
            <li class="list-none">
              <button :class="linkClass(false)" @click="handleLogout">
                <LogOut class="h-4 w-4" />
                <span>Log out</span>
              </button>
            </li>
          </ul>
        </div>

        <button
          class="mx-2 flex items-center gap-2 rounded-lg border bg-card p-2 transition-colors hover:bg-accent"
          :aria-expanded="userMenuOpen"
          @click="userMenuOpen = !userMenuOpen"
        >
          <div
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium"
          >
            {{ initials }}
          </div>
          <div class="flex flex-1 flex-col items-start overflow-hidden">
            <span class="w-full truncate text-left text-sm font-medium">{{ displayName }}</span>
            <span :class="cn('text-xs', user.is_admin ? 'text-primary' : 'text-success')">
              {{ user.is_admin ? "Unlimited Plan" : "Free Plan" }}
            </span>
          </div>
          <ChevronUp
            class="h-4 w-4 shrink-0 text-muted-foreground transition-transform"
            :class="userMenuOpen ? '' : 'rotate-180'"
          />
        </button>
      </div>

      <div v-else class="mt-auto flex flex-col gap-2 p-2">
        <ul class="flex flex-col gap-0.5">
          <li class="list-none">
            <a href="/login" :class="linkClass(currentPath === '/login')">
              <UserRound class="size-4" />
              <span>Login</span>
            </a>
          </li>
        </ul>
      </div>
    </div>

    <main class="flex flex-1 flex-col min-h-screen">
      <header class="flex h-16 shrink-0 items-center gap-2 border-b px-4">
        <Button
          variant="ghost"
          size="icon"
          class="size-7"
          @click="sidebarOpen = !sidebarOpen"
        >
          <PanelLeft />
          <span class="sr-only">Toggle Sidebar</span>
        </Button>
        <h1 class="text-lg font-semibold">{{ title }}</h1>
      </header>

      <div class="flex flex-1 flex-col gap-4 p-4">
        <slot />
      </div>

      <Footer />
    </main>

    <Toaster position="bottom-right" rich-colors theme="dark" />
  </div>
</template>
