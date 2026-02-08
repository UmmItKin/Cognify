import { Sparkles, ChevronDown } from "lucide-react"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Icon } from "@iconify/react"
import { cn } from "@/lib/utils"
import { AuthProvider, useAuth } from "@/hooks/use-auth"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"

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

function TypewriterText({ text, delay = 0, speed = 30 }: { text: string; delay?: number; speed?: number }) {
  const [displayedText, setDisplayedText] = useState("")
  const [started, setStarted] = useState(false)

  useEffect(() => {
    const startTimeout = setTimeout(() => setStarted(true), delay)
    return () => clearTimeout(startTimeout)
  }, [delay])

  useEffect(() => {
    if (!started) return
    
    if (displayedText.length < text.length) {
      const timeout = setTimeout(() => {
        setDisplayedText(text.slice(0, displayedText.length + 1))
      }, speed)
      return () => clearTimeout(timeout)
    }
  }, [displayedText, text, started, speed])

  return (
    <span>
      {displayedText}
      {displayedText.length < text.length && started && (
        <span className="animate-pulse">|</span>
      )}
    </span>
  )
}

function HomePageContent() {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("yearly")
  const { user, isAuthenticated } = useAuth()
  
  const discount = billingCycle === "yearly" ? 40 : 0
  const isUnlimited = isAuthenticated && user?.is_admin
  const currentPlanId = isUnlimited ? "pro" : "free"

  return (
    <div className="flex flex-col items-center px-4 py-8">
      {/* Hero Section */}
      <div className="text-center space-y-6 animate-fade-in mb-12">
        <div className="flex items-center justify-center gap-2 mb-4">
          <Sparkles className="size-8 text-primary animate-pulse" />
        </div>
        
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight animate-slide-up">
          Welcome to{" "}
          <span className="bg-gradient-to-r from-primary to-purple-500 bg-clip-text text-transparent">
            Cognify
          </span>
        </h1>
        
        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
          The all-in-one AI platform for smarter learning, productivity, and creativity.
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          <Button size="lg" variant="outline" className="min-w-[180px] rounded-full">
            See features
          </Button>
          <Button size="lg" className="min-w-[180px] rounded-full">
            Start Learning
          </Button>
        </div>
      </div>

      {/* Pricing Section */}
      <div className="flex flex-col items-center gap-8 w-full max-w-5xl">
        {/* Section Header */}
        <div className="text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">
            Simple, Transparent Pricing
          </h2>
          <p className="mt-2 text-muted-foreground">
            Choose the plan that fits your needs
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
        <div className="grid w-full gap-6 md:grid-cols-3">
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
                    <h3 className="text-lg font-semibold">{plan.name}</h3>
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

      {/* FAQ Section */}
      <div className="flex flex-col items-center gap-8 w-full max-w-3xl mt-16">
        <div className="text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">
            Frequently Asked Questions
          </h2>
          <p className="mt-2 text-muted-foreground">
            Got questions? We've got answers.
          </p>
        </div>

        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="item-1">
            <AccordionTrigger>What is Cognify?</AccordionTrigger>
            <AccordionContent>
              Cognify is an all-in-one AI-powered learning assistant designed to help students and professionals 
              work more efficiently. It includes tools for document processing, flashcard generation, exam preparation, 
              and more.
            </AccordionContent>
          </AccordionItem>
          
          <AccordionItem value="item-2">
            <AccordionTrigger>How does the free plan work?</AccordionTrigger>
            <AccordionContent>
              The free plan gives you access to essential tools with daily limits. You get 5 document processes per day, 
              basic word finder, regex helper, and more. It's perfect for trying out the platform before committing.
            </AccordionContent>
          </AccordionItem>
          
          <AccordionItem value="item-3">
            <AccordionTrigger>Can I cancel my subscription anytime?</AccordionTrigger>
            <AccordionContent>
              Yes! You can cancel your subscription at any time. There are no long-term contracts or hidden fees. 
              If you cancel, you'll continue to have access until the end of your billing period.
            </AccordionContent>
          </AccordionItem>
          
          <AccordionItem value="item-4">
            <AccordionTrigger>What AI models does Cognify use?</AccordionTrigger>
            <AccordionContent>
              Cognify supports multiple AI providers including Grok, OpenAI, DeepSeek, Perplexity, and Google Gemini. 
              You can configure your preferred provider in the settings to suit your needs.
            </AccordionContent>
          </AccordionItem>
          
          <AccordionItem value="item-5">
            <AccordionTrigger>Is my data secure?</AccordionTrigger>
            <AccordionContent>
              Absolutely. We take data security seriously. Your data is encrypted in transit and at rest. 
              We do not share your data with third parties, and you can delete your account and all associated data at any time.
            </AccordionContent>
          </AccordionItem>
          
          <AccordionItem value="item-6">
            <AccordionTrigger>How do I get an invite code?</AccordionTrigger>
            <AccordionContent>
              Invite codes are distributed through our official channels and existing users. 
              Contact us or ask a friend who's already using Cognify to get an invite code.
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </div>
  )
}

export function HomePage() {
  return (
    <AuthProvider>
      <HomePageContent />
    </AuthProvider>
  )
}
