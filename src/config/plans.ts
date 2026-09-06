export type BillingCycle = "monthly" | "yearly"

export interface PlanFeature {
  text: string
  highlight?: string
}

export interface Plan {
  id: string
  name: string
  badge?: string
  badgeColor?: string
  price: { monthly: number; yearly: number }
  currency: string
  period: string
  seat?: string
  description: string
  features: PlanFeature[]
  cta: string
  ctaVariant: "default" | "outline"
  popular?: boolean
}

/**
 * Single source for pricing. PricingPage.tsx and HomePage.tsx each carried
 * their own copy of this array and had drifted apart — HomePage's Free tier had
 * lost "Translation (limited)" and its Pro tier was missing two entries. The
 * fuller PricingPage list is kept as canonical.
 */
export const PLANS: Plan[] = [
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
      { text: "APA Reference Generator" },
    ],
    cta: "Current Plan",
    ctaVariant: "outline",
  },
  {
    id: "pro",
    name: "Pro",
    badge: "Popular",
    badgeColor: "bg-success",
    price: { monthly: 9.99, yearly: 5.99 },
    currency: "$",
    period: "month",
    description: "Unlock unlimited access to all tools",
    features: [
      { text: "Unlimited", highlight: "Document Tools" },
      { text: "Unlimited", highlight: "Word Finder" },
      { text: "Unlimited", highlight: "Translation" },
      { text: "Unlimited", highlight: "APA Reference Generator" },
      { text: "Unlimited", highlight: "Flashcard Generation" },
      { text: "Unlimited", highlight: "Exam Paper Generation" },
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

export const YEARLY_DISCOUNT = 40
