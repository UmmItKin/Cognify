<script setup lang="ts">
import { computed, ref } from "vue"
import { Icon } from "@iconify/vue"
import { cn } from "@/lib/utils"
import Button from "@/components/ui/Button.vue"
import { useAuth } from "@/composables/use-auth"
import { PLANS, YEARLY_DISCOUNT, type BillingCycle } from "@/config/plans"

/**
 * The billing toggle plus the three plan cards. HomePage and PricingPage each
 * had their own near-identical copy of this markup; it lives here once now.
 */

withDefaults(defineProps<{ maxWidth?: string }>(), { maxWidth: "max-w-5xl" })

const { user, isAuthenticated } = useAuth()

const billingCycle = ref<BillingCycle>("yearly")

const discount = computed(() => (billingCycle.value === "yearly" ? YEARLY_DISCOUNT : 0))

// Admins get the unlimited tier; everyone else is on Free until billing exists.
const currentPlanId = computed(() =>
  isAuthenticated.value && user.value?.is_admin ? "pro" : "free"
)

const priceFor = (plan: (typeof PLANS)[number]) =>
  billingCycle.value === "yearly" ? plan.price.yearly : plan.price.monthly

const toggleClass = (active: boolean) =>
  cn(
    "flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors",
    active ? "bg-background text-foreground shadow" : "text-muted-foreground hover:text-foreground"
  )
</script>

<template>
  <div class="flex items-center gap-1 rounded-full bg-muted p-1">
    <button :class="toggleClass(billingCycle === 'monthly')" @click="billingCycle = 'monthly'">
      Pay Monthly
    </button>
    <button :class="toggleClass(billingCycle === 'yearly')" @click="billingCycle = 'yearly'">
      Pay Yearly
      <span
        v-if="discount > 0"
        class="rounded-full bg-success/20 px-2 py-0.5 text-xs font-semibold text-success"
      >
        Save {{ discount }}%
      </span>
    </button>
  </div>

  <div :class="cn('grid w-full gap-6 px-4 md:grid-cols-3', maxWidth)">
    <div
      v-for="plan in PLANS"
      :key="plan.id"
      :class="
        cn(
          'relative flex flex-col rounded-2xl border bg-card p-6',
          plan.id === currentPlanId && 'ring-2 ring-success',
          plan.popular && plan.id !== currentPlanId && 'ring-2 ring-primary'
        )
      "
    >
      <span
        v-if="plan.id === currentPlanId"
        class="absolute -top-3 right-4 rounded-full bg-success px-3 py-1 text-xs font-semibold text-success-ink"
      >
        Current Plan
      </span>
      <span
        v-else-if="plan.badge"
        :class="
          cn(
            'absolute -top-3 right-4 rounded-full px-3 py-1 text-xs font-semibold text-primary-foreground',
            plan.badgeColor || 'bg-primary'
          )
        "
      >
        {{ plan.badge }}
      </span>

      <div class="mb-4">
        <div class="flex items-center gap-2">
          <h2 class="text-lg font-semibold">{{ plan.name }}</h2>
          <span class="text-xs text-muted-foreground">
            Billed {{ billingCycle === "yearly" ? "Annually" : "Monthly" }}
          </span>
        </div>

        <div class="mt-2 flex items-baseline gap-1">
          <span class="text-4xl font-bold">
            {{ plan.currency }}{{ priceFor(plan) === 0 ? "0" : priceFor(plan).toFixed(2) }}
          </span>
          <span class="text-muted-foreground">/ {{ plan.period }}</span>
          <span v-if="plan.seat" class="text-muted-foreground">{{ plan.seat }}</span>
        </div>

        <p class="mt-2 text-sm text-muted-foreground">{{ plan.description }}</p>
      </div>

      <div class="my-4 h-px bg-border" />

      <ul class="mb-6 flex-1 space-y-3">
        <li
          v-for="(feature, idx) in plan.features"
          :key="idx"
          class="flex items-start gap-2 text-sm"
        >
          <Icon icon="lucide:check" class="mt-0.5 h-4 w-4 shrink-0 text-success" />
          <span>
            {{ feature.text }}
            <strong v-if="feature.highlight" class="font-semibold">{{ feature.highlight }}</strong>
          </span>
        </li>
      </ul>

      <Button
        :variant="plan.id === currentPlanId ? 'outline' : plan.ctaVariant"
        :disabled="plan.id === currentPlanId"
        :class="cn('w-full', plan.id === currentPlanId && 'border-success text-success')"
      >
        {{ plan.id === currentPlanId ? "Current Plan" : plan.cta }}
      </Button>
    </div>
  </div>
</template>
