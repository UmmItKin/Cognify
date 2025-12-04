import { OTPForm } from "@/components/features/auth/otp-form"

export function OtpPage() {
  return (
    <div className="bg-background flex min-h-[80vh] flex-col items-center justify-center gap-6 p-6 md:p-10">
      <div className="w-full max-w-sm">
        <OTPForm />
      </div>
    </div>
  )
}
