import { LoginForm } from "@/components/features/auth/login-form"

interface LoginPageProps {
  onNavigate?: (section: string) => void
}

export function LoginPage({ onNavigate }: LoginPageProps) {
  return (
    <div className="bg-background flex min-h-[80vh] flex-col items-center justify-center gap-6 p-6 md:p-10">
      <div className="w-full max-w-sm">
        <LoginForm 
          onLoginSuccess={() => window.location.href = "/"} 
          onNavigateSignup={() => onNavigate?.("signup")}
        />
      </div>
    </div>
  )
}
