import { LoginPage } from "@/components/features/auth/LoginPage";
import { SignupPage } from "@/components/features/auth/SignupPage";
import { OtpPage } from "@/components/features/auth/OtpPage";
import { AuthProvider } from "@/hooks/use-auth";

export const AstroLoginPage = () => (
  <AuthProvider>
    <LoginPage onNavigate={(section) => {
      if (section === "signup") window.location.href = "/signup";
      else if (section === "otp") window.location.href = "/otp";
      else window.location.href = "/";
    }} />
  </AuthProvider>
);

export const AstroSignupPage = () => (
  <AuthProvider>
    <SignupPage onNavigate={(section) => {
      if (section === "login") window.location.href = "/login";
      else if (section === "otp") window.location.href = "/otp";
      else window.location.href = "/";
    }} />
  </AuthProvider>
);

export const AstroOtpPage = () => (
  <AuthProvider>
    <OtpPage onNavigate={(section) => {
        if (section === "login") window.location.href = "/login";
        else window.location.href = "/";
    }} />
  </AuthProvider>
);
