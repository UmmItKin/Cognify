<script setup lang="ts">
import { Home } from "lucide-vue-next"
import { useRouter } from "@/composables/use-router"

const { navigate } = useRouter()
</script>

<template>
  <div class="flex-1 flex items-center justify-center">
    <div class="text-center">
      <h1 class="text-8xl font-bold text-primary mb-4">404</h1>
      <h2 class="text-2xl font-semibold text-foreground mb-4">Page Not Found</h2>
      <p class="text-muted-foreground mb-8 max-w-md">
        The page you're looking for doesn't exist or has been moved.
      </p>
      <a
        href="/"
        class="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-full hover:bg-primary/90 transition-colors"
        @click.prevent="navigate('/')"
      >
        <Home class="size-5" />
        Back to Home
      </a>
    </div>
  </div>
</template>
