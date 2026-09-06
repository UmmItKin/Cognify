<script setup lang="ts">
import { Sparkles } from "lucide-vue-next"
import Button from "@/components/ui/Button.vue"
import Accordion from "@/components/ui/Accordion.vue"
import AccordionItem from "@/components/ui/AccordionItem.vue"
import AccordionTrigger from "@/components/ui/AccordionTrigger.vue"
import AccordionContent from "@/components/ui/AccordionContent.vue"
import PricingCards from "@/components/features/pricing/PricingCards.vue"

/**
 * The pricing block here used to be a second, drifted copy of PricingPage's
 * markup and PLANS array. It now renders the shared PricingCards component.
 *
 * The React version also shipped a TypewriterText component that nothing on the
 * page rendered; it was dropped rather than ported.
 */

const faqs = [
  {
    q: "What is Cognify?",
    a: "Cognify is an all-in-one AI-powered learning assistant designed to help students and professionals work more efficiently. It includes tools for document processing, flashcard generation, exam preparation, and more.",
  },
  {
    q: "How does the free plan work?",
    a: "The free plan gives you access to essential tools with daily limits. You get 5 document processes per day, basic word finder, and more. It's perfect for trying out the platform before committing.",
  },
  {
    q: "Can I cancel my subscription anytime?",
    a: "Yes! You can cancel your subscription at any time. There are no long-term contracts or hidden fees. If you cancel, you'll continue to have access until the end of your billing period.",
  },
  {
    q: "What AI models does Cognify use?",
    a: "Cognify supports multiple AI providers including Grok, Perplexity, and Google Gemini. You can configure your preferred provider in the settings to suit your needs.",
  },
  {
    q: "Is my data secure?",
    a: "Absolutely. We take data security seriously. Your data is encrypted in transit and at rest. We do not share your data with third parties, and you can delete your account and all associated data at any time.",
  },
  {
    q: "How do I get an invite code?",
    a: "Invite codes are distributed through our official channels and existing users. Contact us or ask a friend who's already using Cognify to get an invite code.",
  },
]
</script>

<template>
  <div class="flex flex-col items-center px-4 py-8">
    <div class="text-center space-y-6 animate-fade-in mb-12">
      <div class="flex items-center justify-center gap-2 mb-4">
        <Sparkles class="size-8 text-primary animate-pulse" />
      </div>

      <h1 class="text-4xl md:text-5xl font-bold tracking-tight animate-slide-up">
        Welcome to
        <!-- Solid accent, not a gradient: gradient text is banned in every genre
             (slop-test gate 2) and was the loudest AI tell on the page. -->
        <span class="text-primary">Cognify</span>
      </h1>

      <p class="text-xl text-muted-foreground max-w-2xl mx-auto">
        The all-in-one AI platform for smarter learning, productivity, and creativity.
      </p>

      <div class="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
        <Button size="lg" variant="outline" class="min-w-[180px] rounded-full">
          See features
        </Button>
        <Button size="lg" class="min-w-[180px] rounded-full">Start Learning</Button>
      </div>
    </div>

    <div class="flex flex-col items-center gap-8 w-full max-w-5xl">
      <div class="text-center">
        <h2 class="text-2xl font-bold sm:text-3xl">Simple, Transparent Pricing</h2>
        <p class="mt-2 text-muted-foreground">Choose the plan that fits your needs</p>
      </div>

      <PricingCards />

      <p class="text-center text-sm text-muted-foreground">
        All plans include access to core features. Upgrade anytime. Cancel anytime.
      </p>
    </div>

    <div class="flex flex-col items-center gap-8 w-full max-w-3xl mt-16">
      <div class="text-center">
        <h2 class="text-2xl font-bold sm:text-3xl">Frequently Asked Questions</h2>
        <p class="mt-2 text-muted-foreground">Got questions? We've got answers.</p>
      </div>

      <Accordion type="single" collapsible class="w-full">
        <AccordionItem v-for="(faq, i) in faqs" :key="i" :value="`item-${i + 1}`">
          <AccordionTrigger>{{ faq.q }}</AccordionTrigger>
          <AccordionContent>{{ faq.a }}</AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  </div>
</template>
