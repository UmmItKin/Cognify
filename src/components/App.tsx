import { useState } from "react"
import { AppLayout } from "@/components/AppLayout"
import { HomePage } from "@/components/HomePage"
import { HumanizerInterface } from "@/components/HumanizerInterface"
import { HistoryList } from "@/components/HistoryList"
import { SettingsForm } from "@/components/SettingsForm"
import { WordFinder } from "@/components/WordFinder"
import { TranslateInterface } from "@/components/TranslateInterface"
import { RegexHelper } from "@/components/RegexHelper"
import { LinuxCommandAgent } from "@/components/LinuxCommandAgent"
import { ApaReferenceGenerator } from "@/components/ApaReferenceGenerator"
import { LoginPage } from "@/components/LoginPage"
import { SignupPage } from "@/components/SignupPage"
import { OtpPage } from "@/components/OtpPage"

type Section = "home" | "Humanizer" | "word-finder" | "translate" | "regex-helper" | "linux-command" | "apa-reference" | "history" | "settings" | "login" | "signup" | "otp"

export function App() {
  const [currentSection, setCurrentSection] = useState<Section>("home")

  const renderSection = () => {
    switch (currentSection) {
      case "home":
        return <HomePage />
      case "Humanizer":
        return <HumanizerInterface />
      case "word-finder":
        return <WordFinder />
      case "translate":
        return <TranslateInterface />
      case "regex-helper":
        return <RegexHelper />
      case "linux-command":
        return <LinuxCommandAgent />
      case "apa-reference":
        return <ApaReferenceGenerator />
      case "history":
        return <HistoryList />
      case "settings":
        return <SettingsForm />
      case "login":
        return <LoginPage onNavigate={(section) => setCurrentSection(section as Section)} />
      case "signup":
        return <SignupPage onNavigate={(section) => setCurrentSection(section as Section)} />
      case "otp":
        return <OtpPage />
      default:
        return <HomePage />
    }
  }

  const getTitleForSection = (section: Section): string => {
    switch (section) {
      case "home":
        return "Getting Started"
      case "Humanizer":
        return "Humanizer AI"
      case "word-finder":
        return "Word Alternatives Finder"
      case "translate":
        return "AI Translate (中文 → English)"
      case "regex-helper":
        return "Regex Helper"
      case "linux-command":
        return "GNU/Linux Command Helper"
      case "apa-reference":
        return "APA 7th Reference Generator"
      case "history":
        return "History"
      case "settings":
        return "Settings"
      case "login":
        return "Login"
      case "signup":
        return "Sign Up"
      case "otp":
        return "Verify OTP"
      default:
        return "Getting Started"
    }
  }

  return (
    <AppLayout 
      currentSection={currentSection} 
      onSectionChange={(section) => setCurrentSection(section as Section)}
      title={getTitleForSection(currentSection)}
    >
      {renderSection()}
    </AppLayout>
  )
}
