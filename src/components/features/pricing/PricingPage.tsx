import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Icon } from "@iconify/react"
import { cn } from "@/lib/utils"
import { AuthProvider, useAuth } from "@/hooks/use-auth"

type BillingCycle = "monthly" | "yearly"

interface PlanFeature {
  text: string
  highlight?: string
}

interface Plan {
  id: string
  name: string
  badge?: string
  badgeColor?: string
  price: {
    monthly: number
    yearly: number
  }
  currency: string
  period: string
  seat?: string
  description: string
  features: PlanFeature[]
  cta: string
  ctaVariant: "default" | "outline"
  popular?: boolean
}

const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    price: { monthly: 0, yearly: 0 },
    currency: "$",
    period: "month",
    description: "Get started with essential tools",
    features: [
      { text: "5 document processes / day" },
      { text: "Basic Word Finder" },
      { text: "Translation (limited)" },
      { text: "Regex Helper" },
      { text: "Linux Command Helper" },
      { text: "APA Reference Generator" },
    ],
    cta: "Current Plan",
    ctaVariant: "outline",
  },
  {
    id: "pro",
    name: "Pro",
    badge: "Popular",
    badgeColor: "bg-green-500",
    price: { monthly: 9.99, yearly: 5.99 },
    currency: "$",
    period: "month",
    description: "Unlock unlimited access to all tools",
    features: [
      { text: "Unlimited", highlight: "Document Tools" },
      { text: "Unlimited", highlight: "Word Finder" },
      { text: "Unlimited", highlight: "Translation" },
      { text: "Unlimited", highlight: "Regex Helper" },
      { text: "Unlimited", highlight: "Linux Command Agent" },
      { text: "Unlimited", highlight: "APA Reference Generator" },
      { text: "Unlimited", highlight: "Flashcard Generation" },
      { text: "Lecture Mode", highlight: "(Voice AI)" },
      { text: "Priority support" },
    ],
    cta: "Start Free Trial →",
    ctaVariant: "default",
    popular: true,
  },
  {
    id: "team",
    name: "Team",
    price: { monthly: 7.99, yearly: 4.99 },
    currency: "$",
    period: "month",
    seat: "/ seat",
    description: "For teams and organizations",
    features: [
      { text: "Everything in Pro" },
      { text: "Centralized", highlight: "team billing" },
      { text: "Shared", highlight: "workspaces" },
      { text: "Team", highlight: "usage analytics" },
      { text: "Admin", highlight: "dashboard" },
      { text: "Custom", highlight: "permissions" },
      { text: "Priority", highlight: "support" },
    ],
    cta: "Contact Sales →",
    ctaVariant: "outline",
  },
]

function PricingContent() {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("yearly")
  const { user, isAuthenticated } = useAuth()

  const discount = billingCycle === "yearly" ? 40 : 0
  
  // Determine user's current plan
  const isUnlimited = isAuthenticated && user?.is_admin
  const currentPlanId = isUnlimited ? "pro" : "free"

  return (
    <div className="flex flex-col items-center gap-8 py-8">
      {/* Header */}
      <div className="text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">
            Cognify, Your ALL-in-one AI Assistant
        </h1>
        <p className="mt-3 text-muted-foreground">
          Learn smartly, work effectively, and boost your productivity with Cognify's powerful tools.
        </p>
      </div>

      {/* Billing Toggle */}
      <div className="flex items-center gap-1 rounded-full bg-muted p-1">
        <button
          onClick={() => setBillingCycle("monthly")}
          className={cn(
            "rounded-full px-4 py-2 text-sm font-medium transition-colors",
            billingCycle === "monthly"
              ? "bg-background text-foreground shadow"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Pay Monthly
        </button>
        <button
          onClick={() => setBillingCycle("yearly")}
          className={cn(
            "flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors",
            billingCycle === "yearly"
              ? "bg-background text-foreground shadow"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Pay Yearly
          {discount > 0 && (
            <span className="rounded-full bg-green-500/20 px-2 py-0.5 text-xs font-semibold text-green-400">
              Save {discount}%
            </span>
          )}
        </button>
      </div>

      {/* Pricing Cards */}
      <div className="grid w-full max-w-5xl gap-6 px-4 md:grid-cols-3">
        {PLANS.map((plan) => {
          const price = billingCycle === "yearly" ? plan.price.yearly : plan.price.monthly
          const isCurrentPlan = plan.id === currentPlanId

          return (
            <div
              key={plan.id}
              className={cn(
                "relative flex flex-col rounded-2xl border bg-card p-6",
                isCurrentPlan && "ring-2 ring-green-500",
                plan.popular && !isCurrentPlan && "ring-2 ring-primary"
              )}
            >
              {/* Badge */}
              {isCurrentPlan ? (
                <span className="absolute -top-3 right-4 rounded-full bg-green-500 px-3 py-1 text-xs font-semibold text-white">
                  Current Plan
                </span>
              ) : plan.badge && (
                <span
                  className={cn(
                    "absolute -top-3 right-4 rounded-full px-3 py-1 text-xs font-semibold text-white",
                    plan.badgeColor || "bg-primary"
                  )}
                >
                  {plan.badge}
                </span>
              )}

              {/* Plan Header */}
              <div className="mb-4">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold">{plan.name}</h2>
                  <span className="text-xs text-muted-foreground">
                    Billed {billingCycle === "yearly" ? "Annually" : "Monthly"}
                  </span>
                </div>

                {/* Price */}
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-4xl font-bold">
                    {plan.currency}{price === 0 ? "0" : price.toFixed(2)}
                  </span>
                  <span className="text-muted-foreground">/ {plan.period}</span>
                  {plan.seat && (
                    <span className="text-muted-foreground">{plan.seat}</span>
                  )}
                </div>

                <p className="mt-2 text-sm text-muted-foreground">
                  {plan.description}
                </p>
              </div>

              {/* Divider */}
              <div className="my-4 h-px bg-border" />

              {/* Features */}
              <ul className="mb-6 flex-1 space-y-3">
                {plan.features.map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-sm">
                    <Icon
                      icon="lucide:check"
                      className="mt-0.5 h-4 w-4 shrink-0 text-green-500"
                    />
                    <span>
                      {feature.highlight ? (
                        <>
                          {feature.text}{" "}
                          <strong className="font-semibold">{feature.highlight}</strong>
                        </>
                      ) : (
                        feature.text
                      )}
                    </span>
                  </li>
                ))}
              </ul>

              {/* CTA Button */}
              <Button
                variant={isCurrentPlan ? "outline" : plan.ctaVariant}
                className={cn(
                  "w-full",
                  isCurrentPlan && "border-green-500 text-green-500",
                  plan.popular && !isCurrentPlan && plan.ctaVariant === "default" && "bg-primary hover:bg-primary/90"
                )}
                disabled={isCurrentPlan}
              >
                {isCurrentPlan ? "Current Plan" : plan.cta}
              </Button>
            </div>
          )
        })}
      </div>

      {/* Footer Note */}
      <p className="text-center text-sm text-muted-foreground">
        All plans include access to core features. Upgrade anytime. Cancel anytime.
      </p>
    </div>
  )
}

export function PricingPage() {
  return (
    <AuthProvider>
      <PricingContent />
    </AuthProvider>
  )
}
