<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import { LogOut, Moon, Settings, Sun } from "lucide-vue-next"
import { Toaster } from "vue-sonner"
import "vue-sonner/style.css"
import { cn } from "@/lib/utils"
import { useAuth } from "@/composables/use-auth"
import { useTopLoader } from "@/composables/use-top-loader"
import { menuGroups } from "@/config/menu"
import Button from "@/components/ui/Button.vue"
import Footer from "@/components/layout/Footer.vue"

const props = withDefaults(defineProps<{ currentPath?: string }>(), {
  currentPath: "/",
})

const { user, isAuthenticated, logout } = useAuth()
const {
  progress: loaderProgress,
  active: loaderActive,
  transitioning: loaderTransitioning,
  start: startLoader,
  done: doneLoader,
} = useTopLoader()

const accountMenuOpen = ref(false)
const isDark = ref(false)

function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle("dark", isDark.value)
  localStorage.setItem("theme", isDark.value ? "dark" : "light")
}

const displayName = computed(() => user.value?.display_name || user.value?.email || "")

const initials = computed(() =>
  displayName.value
    .split(/[\s@]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("")
)

const navItems = computed(() => {
  const items = [
    { id: "home", title: "Home", href: "/" },
    ...menuGroups.flatMap((g) => g.items.map((item) => ({ id: item.id, title: item.title, href: item.href }))),
  ]
  if (user.value?.is_admin) {
    items.push({ id: "settings", title: "Settings", href: "/settings" })
  }
  return items
})

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && accountMenuOpen.value) {
    accountMenuOpen.value = false
  }
}

function onBeforePrep() {
  startLoader()
}

function onPageLoad() {
  doneLoader()
}

onMounted(() => {
  isDark.value = document.documentElement.classList.contains("dark")
  window.addEventListener("keydown", onKeydown)
  document.addEventListener("astro:before-preparation", onBeforePrep)
  document.addEventListener("astro:page-load", onPageLoad)
})

onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown)
  document.removeEventListener("astro:before-preparation", onBeforePrep)
  document.removeEventListener("astro:page-load", onPageLoad)
})

function handleLogout() {
  accountMenuOpen.value = false
  logout()
  window.location.href = "/"
}

const navPillClass = (active: boolean) =>
  cn(
    "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
    active
      ? "bg-primary/12 text-primary"
      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
  )
</script>

<template>
  <div class="flex min-h-screen w-full flex-col bg-background text-foreground">
    <div
      role="progressbar"
      aria-label="Page loading"
      :aria-hidden="!loaderActive"
      :class="
        cn(
          'fixed top-0 left-0 right-0 z-50 h-[3px] pointer-events-none transition-opacity duration-400',
          loaderActive ? 'opacity-100' : 'opacity-0'
        )
      "
    >
      <div
        class="h-full bg-primary shadow-[0_0_8px_var(--color-glow)]"
        :class="loaderTransitioning ? 'transition-[width] duration-300 ease-out' : ''"
        :style="{ width: `${loaderProgress}%` }"
      />
    </div>

    <header class="sticky top-0 z-40 h-16 w-full border-b bg-card">
      <div class="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div class="flex items-center gap-6">
          <a href="/" class="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
            <img src="/favicon.svg" alt="Cognify" class="size-7 rounded-md" />
            <span>Cognify</span>
          </a>

          <nav class="flex items-center gap-1">
            <a
              v-for="item in navItems"
              :key="item.id"
              :href="item.href"
              :class="navPillClass(currentPath === item.href)"
            >
              {{ item.title }}
            </a>
          </nav>
        </div>

        <div class="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            class="size-9 rounded-full"
            :title="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" class="size-4" />
            <Moon v-else class="size-4" />
          </Button>

          <div v-if="isAuthenticated && user" class="relative">
          <button
            type="button"
            class="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground ring-2 ring-transparent hover:ring-primary/25 transition-all cursor-pointer"
            :aria-expanded="accountMenuOpen"
            title="Account"
            @click="accountMenuOpen = !accountMenuOpen"
          >
            {{ initials }}
          </button>

          <div
            v-if="accountMenuOpen"
            class="fixed inset-0 z-40"
            @click="accountMenuOpen = false"
          />
          <Transition
            enter-active-class="transition duration-150 ease-out"
            enter-from-class="opacity-0 scale-95"
            enter-to-class="opacity-100 scale-100"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100 scale-100"
            leave-to-class="opacity-0 scale-95"
          >
            <div
              v-if="accountMenuOpen"
              class="absolute right-0 top-full z-50 mt-2 w-72 origin-top-right rounded-3xl bg-card p-5 shadow-xl space-y-4"
            >
            <p class="text-center text-xs text-muted-foreground truncate">{{ user.email }}</p>

            <div class="flex flex-col items-center gap-2 text-center">
              <div class="flex size-16 items-center justify-center rounded-full bg-primary text-xl font-semibold text-primary-foreground">
                {{ initials }}
              </div>
              <p class="text-base font-medium text-foreground">
                Hi, {{ user.display_name || "there" }}!
              </p>
            </div>

            <div class="flex flex-col gap-2 pt-1">
              <Button
                v-if="user.is_admin"
                as-child
                variant="outline"
                class="w-full rounded-full"
                @click="accountMenuOpen = false"
              >
                <a href="/settings">
                  <Settings class="mr-2 size-4" />
                  Manage Provider Settings
                </a>
              </Button>
              <Button
                variant="outline"
                class="w-full rounded-full text-danger hover:text-danger"
                @click="handleLogout"
              >
                <LogOut class="mr-2 size-4" />
                Sign out
              </Button>
            </div>
            </div>
          </Transition>
        </div>

        <div v-else class="flex items-center gap-2">
          <Button as-child size="sm" class="rounded-full px-5">
            <a href="/login">Sign in</a>
          </Button>
        </div>
        </div>
      </div>
    </header>

    <main class="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <slot />
    </main>

    <Footer />

    <Toaster position="bottom-right" rich-colors :theme="isDark ? 'dark' : 'light'" />
  </div>
</template>
