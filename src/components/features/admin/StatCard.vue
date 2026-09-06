<script setup lang="ts">
import type { Component } from "vue"

defineProps<{
  title: string
  value: number | string
  icon: Component
  description?: string
  trend?: { value: number; label: string }
}>()
</script>

<template>
  <div class="rounded-xl border bg-card p-4">
    <div class="flex items-center justify-between">
      <span class="text-sm text-muted-foreground">{{ title }}</span>
      <component :is="icon" class="size-5 text-muted-foreground" />
    </div>
    <div class="mt-2">
      <span class="text-2xl font-bold">{{ value }}</span>
      <span v-if="trend" class="ml-2 text-sm text-success">
        +{{ trend.value }} {{ trend.label }}
      </span>
    </div>
    <p v-if="description" class="mt-1 text-xs text-muted-foreground">{{ description }}</p>
  </div>
</template>
