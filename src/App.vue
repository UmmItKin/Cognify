<script setup lang="ts">
import { computed } from "vue"
import Shell from "@/components/layout/Shell.vue"
import HomePage from "@/components/layout/HomePage.vue"
import DocumentTools from "@/components/features/document/DocumentTools.vue"
import NodePractice from "@/components/features/practice/NodePractice.vue"
import AdminSettings from "@/components/features/settings/AdminSettings.vue"
import NotFound from "@/components/layout/NotFound.vue"
import { useRouter } from "@/composables/use-router"

const { currentPath } = useRouter()

const activeComponent = computed(() => {
  switch (currentPath.value) {
    case "/":
      return HomePage
    case "/document":
      return DocumentTools
    case "/practice":
      return NodePractice
    case "/settings":
      return AdminSettings
    default:
      return NotFound
  }
})
</script>

<template>
  <Shell :current-path="currentPath">
    <component :is="activeComponent" />
  </Shell>
</template>
