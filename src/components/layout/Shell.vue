<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { Moon, Sun } from "lucide-vue-next"
import { Toaster } from "vue-sonner"
import "vue-sonner/style.css"
import { cn } from "@/lib/utils"
import { useTopLoader } from "@/composables/use-top-loader"
import { useRouter } from "@/composables/use-router"
import { menuGroups } from "@/config/menu"
import Button from "@/components/ui/Button.vue"
import Footer from "@/components/layout/Footer.vue"

const props = withDefaults(defineProps<{ currentPath?: string }>(), {
  currentPath: "/",
})

const { navigate } = useRouter()
const {
  progress: loaderProgress,
  active: loaderActive,
  transitioning: loaderTransitioning,
} = useTopLoader()

const isDark = ref(true)

function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle("dark", isDark.value)
  localStorage.setItem("theme", isDark.value ? "dark" : "light")
}

const navItems = computed(() => [
  { id: "home", title: "Home", href: "/" },
  ...menuGroups.flatMap((g) => g.items.map((item) => ({ id: item.id, title: item.title, href: item.href }))),
  { id: "settings", title: "Settings", href: "/settings" },
])

onMounted(() => {
  isDark.value = document.documentElement.classList.contains("dark")
})

const navPillClass = (active: boolean) =>
  cn(
    "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
    active
      ? "bg-primary/12 text-primary"
      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
  )
</script>

<template>
  <div class="flex min-h-[calc(100vh/var(--app-zoom,1))] w-full flex-col bg-background text-foreground">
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
      <div class="mx-auto flex h-full w-full items-center justify-between gap-4 px-4 sm:px-6">
        <div class="flex items-center gap-6">
          <a
            href="/"
            class="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground"
            @click.prevent="navigate('/')"
          >
            <img src="/favicon.svg" alt="Cognify" class="size-7 rounded-md" />
            <span>Cognify</span>
          </a>

          <nav class="flex items-center gap-1">
            <a
              v-for="item in navItems"
              :key="item.id"
              :href="item.href"
              :class="navPillClass(currentPath === item.href)"
              @click.prevent="navigate(item.href)"
            >
              {{ item.title }}
            </a>
          </nav>
        </div>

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
      </div>
    </header>

    <main class="flex w-full flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
      <slot />
    </main>

    <Footer />

    <Toaster position="bottom-right" rich-colors :theme="isDark ? 'dark' : 'light'" />
  </div>
</template>
