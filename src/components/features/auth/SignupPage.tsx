import { SignupForm } from "@/components/features/auth/signup-form"

interface SignupPageProps {
  onNavigate?: (section: string) => void
}

export function SignupPage({ onNavigate }: SignupPageProps) {
  return (
    <div className="bg-background flex min-h-[80vh] flex-col items-center justify-center gap-6 p-6 md:p-10">
      <div className="w-full max-w-sm">
        <SignupForm 
          onSignupSuccess={() => window.location.href = "/"} 
          onNavigateLogin={() => onNavigate?.("login")}
        />
      </div>
    </div>
  )
}
