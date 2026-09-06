<script setup lang="ts">
import PricingCards from "./PricingCards.vue"
</script>

<template>
  <div class="flex flex-col items-center gap-8 py-8">
    <div class="text-center">
      <h1 class="text-3xl font-bold sm:text-4xl">
        Cognify, Your ALL-in-one AI Assistant
      </h1>
      <p class="mt-3 text-muted-foreground">
        Learn smartly, work effectively, and boost your productivity with
        Cognify's powerful tools.
      </p>
    </div>

    <PricingCards />

    <p class="text-center text-sm text-muted-foreground">
      All plans include access to core features. Upgrade anytime. Cancel anytime.
    </p>
  </div>
</template>
