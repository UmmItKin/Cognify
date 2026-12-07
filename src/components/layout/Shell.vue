<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import { LogOut, Settings } from "lucide-vue-next"
import { Toaster } from "vue-sonner"
import "vue-sonner/style.css"
import { cn } from "@/lib/utils"
import { useAuth } from "@/composables/use-auth"
import { useTopLoader } from "@/composables/use-top-loader"
import { menuGroups } from "@/config/menu"
import Footer from "@/components/layout/Footer.vue"

const props = withDefaults(defineProps<{ currentPath?: string }>(), {
  currentPath: "/",
})

const { user, isAuthenticated, logout } = useAuth()
const { progress: loaderProgress, active: loaderActive, transitioning: loaderTransitioning, start: startLoader, done: doneLoader } =
  useTopLoader()
const accountMenuOpen = ref(false)

const navItems = computed(() => [
  { id: "home", title: "Home", href: "/" },
  ...menuGroups.flatMap((g) => g.items.map((item) => ({ id: item.id, title: item.title, href: item.href }))),
])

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

const navLinkClass = (active: boolean) =>
  cn(
    "text-sm font-medium transition-colors py-1",
    active
      ? "text-foreground underline underline-offset-8 decoration-2"
      : "text-muted-foreground hover:text-foreground"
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

    <header class="sticky top-0 z-40 h-14 w-full border-b bg-card">
      <nav class="mx-auto flex h-full max-w-6xl items-center gap-6 px-4 sm:px-6">
        <a
          v-for="item in navItems"
          :key="item.id"
          :href="item.href"
          :class="navLinkClass(currentPath === item.href)"
        >
          {{ item.title }}
        </a>

        <div v-if="isAuthenticated && user" class="relative">
          <button
            type="button"
            :class="navLinkClass(currentPath === '/settings')"
            :aria-expanded="accountMenuOpen"
            @click="accountMenuOpen = !accountMenuOpen"
          >
            Account
          </button>

          <div
            v-if="accountMenuOpen"
            class="fixed inset-0 z-40"
            @click="accountMenuOpen = false"
          />
          <div
            v-if="accountMenuOpen"
            class="absolute left-0 top-full z-50 mt-2 w-48 rounded-lg border bg-card p-1 shadow-lg"
          >
            <div class="px-2.5 py-1.5 text-xs text-muted-foreground truncate border-b mb-1">
              {{ user.display_name || user.email }}
            </div>
            <a
              v-if="user.is_admin"
              href="/settings"
              class="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-muted transition-colors"
              @click="accountMenuOpen = false"
            >
              <Settings class="size-4" />
              <span>Settings</span>
            </a>
            <button
              type="button"
              class="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-danger hover:bg-muted transition-colors"
              @click="handleLogout"
            >
              <LogOut class="size-4" />
              <span>Log out</span>
            </button>
          </div>
        </div>

        <a
          v-else
          href="/login"
          :class="navLinkClass(currentPath === '/login' || currentPath === '/signup')"
        >
          Account
        </a>
      </nav>
    </header>

    <main class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
      <slot />
    </main>

    <Footer />

    <Toaster position="bottom-right" rich-colors theme="light" />
  </div>
</template>
