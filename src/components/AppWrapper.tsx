import type { ReactNode } from "react"
import { FileText, Settings, History, BookOpen, Languages, Regex, Terminal, GraduationCap, Home, UserRound } from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
  SidebarFooter,
  SidebarSeparator,
} from "@/components/ui/sidebar"
import { Footer } from "@/components/FooterReact"
import { Toaster } from "sonner"
import { useState } from "react"
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate } from "react-router-dom"

// Import all section components
import { HomePage } from "@/components/HomePage"
import { DocumentTools } from "@/components/DocumentTools"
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
import { NotFound } from "@/components/NotFound"

// Menu items grouped by category
const menuGroups = [
  {
    label: null,
    items: [
      { id: "home", title: "Home", icon: Home, href: "/" },
    ],
  },
  {
    label: "Writing Tools",
    items: [
      { id: "document", title: "Document Tools", icon: FileText, href: "/document" },
      { id: "word-finder", title: "Word Finder", icon: BookOpen, href: "/word-finder" },
      { id: "apa-reference", title: "APA Reference", icon: GraduationCap, href: "/apa-reference" },
    ],
  },
  {
    label: "Developer Tools",
    items: [
      { id: "regex-helper", title: "Regex Helper", icon: Regex, href: "/regex-helper" },
      { id: "linux-command", title: "Linux Command", icon: Terminal, href: "/linux-command" },
    ],
  },
  {
    label: "Language",
    items: [
      { id: "translate", title: "AI Translate", icon: Languages, href: "/translate" },
    ],
  },
  {
    label: "You",
    items: [
      { id: "history", title: "History", icon: History, href: "/history" },
      { id: "settings", title: "Settings", icon: Settings, href: "/settings" },
    ],
  },
]

// Flatten for route lookups
const allMenuItems = menuGroups.flatMap(group => group.items)

const routeTitles: Record<string, string> = {
  "/": "LK AI",
  "/document": "Document Tools",
  "/word-finder": "Word Alternatives Finder",
  "/translate": "AI Translate (中文 → English)",
  "/regex-helper": "Regex Helper",
  "/linux-command": "GNU/Linux Command Helper",
  "/apa-reference": "APA 7th Reference Generator",
  "/history": "History",
  "/settings": "Settings",
  "/login": "Login",
  "/signup": "Sign Up",
  "/otp": "Verify OTP",
}

function getPageTitle(pathname: string): string {
  return routeTitles[pathname] || "Page Not Found"
}

function SidebarContentWrapper() {
  const location = useLocation()
  const currentPath = location.pathname
  
  return (
    <SidebarContent>
      {/* Logo */}
      <div className="px-4 py-4 border-b border-border">
        <h2 className="text-lg font-bold">LK AI</h2>
      </div>
      
      {/* Menu Groups */}
      {menuGroups.map((group, groupIndex) => (
        <div key={group.label || 'main'}>
          {groupIndex > 0 && <SidebarSeparator className="my-2" />}
          <SidebarGroup>
            {group.label && (
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      asChild
                      isActive={currentPath === item.href}
                    >
                      <Link to={item.href}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </div>
      ))}
    </SidebarContent>
  )
}

function LoginPageWrapper() {
  const navigate = useNavigate()
  return <LoginPage onNavigate={(section) => {
    if (section === "signup") {
      navigate("/signup")
      return
    }
    if (section === "otp") {
      navigate("/otp")
      return
    }
    const path = allMenuItems.find(item => item.id === section)?.href || "/"
    navigate(path)
  }} />
}

function SignupPageWrapper() {
  const navigate = useNavigate()
  return <SignupPage onNavigate={(section) => {
    if (section === "login") {
      navigate("/login")
      return
    }
    if (section === "otp") {
      navigate("/otp")
      return
    }
    const path = allMenuItems.find(item => item.id === section)?.href || "/"
    navigate(path)
  }} />
}

function AppContent() {
  const location = useLocation()
  const currentPath = location.pathname
  const title = getPageTitle(currentPath)
  
  const [open, setOpen] = useState(false)

  return (
    <SidebarProvider 
      open={open}
      onOpenChange={setOpen}
    >
      <Sidebar collapsible="offcanvas">
        <SidebarContentWrapper />
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton 
                asChild
                tooltip="Login"
                isActive={currentPath === "/login"}
              >
                <Link to="/login">
                  <UserRound />
                  <span>Login</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="flex flex-col min-h-screen">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger />
          <h1 className="text-lg font-semibold">{title}</h1>
        </header>
        <div className="flex flex-1 flex-col gap-4 p-4">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/document" element={<DocumentTools />} />
            <Route path="/word-finder" element={<WordFinder />} />
            <Route path="/translate" element={<TranslateInterface />} />
            <Route path="/regex-helper" element={<RegexHelper />} />
            <Route path="/linux-command" element={<LinuxCommandAgent />} />
            <Route path="/apa-reference" element={<ApaReferenceGenerator />} />
            <Route path="/history" element={<HistoryList />} />
            <Route path="/settings" element={<SettingsForm />} />
            <Route path="/login" element={<LoginPageWrapper />} />
            <Route path="/signup" element={<SignupPageWrapper />} />
            <Route path="/otp" element={<OtpPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
        <Footer />
      </SidebarInset>
      <Toaster position="bottom-right" richColors theme="dark" />
    </SidebarProvider>
  )
}

export function AppWrapper() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  )
}
