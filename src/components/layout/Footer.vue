<script setup lang="ts">
import { Copyright } from "lucide-vue-next"

const currentYear = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-border mt-auto">
    <div class="px-4 py-6">
      <div class="flex items-center justify-center">
        <div class="flex items-center gap-2 text-sm text-muted-foreground">
          <Copyright class="size-4" />
          <span>{{ currentYear }} Cognify. All rights reserved.</span>
        </div>
      </div>
    </div>
  </footer>
</template>
