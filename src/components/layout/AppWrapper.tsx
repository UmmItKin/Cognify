import type { ReactNode } from "react"
import { FileText, Settings, History, BookOpen, Languages, Regex, Terminal, GraduationCap, UserRound, Layers, Sparkles, Mic, LogOut, Shield } from "lucide-react"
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
} from "@/components/layout/sidebar"
import { Footer } from "@/components/layout/FooterReact"
import { Toaster } from "sonner"
import { useState } from "react"
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate } from "react-router-dom"
import { AuthProvider, useAuth } from "@/hooks/use-auth"

// Import all section components
import { HomePage } from "@/components/layout/HomePage"
import { DocumentTools } from "@/components/features/document/DocumentTools"
import { HistoryList } from "@/components/features/history/HistoryList"
import { AdminSettings } from "@/components/features/settings/AdminSettings"
import { WordFinder } from "@/components/features/word-finder/WordFinder"
import { TranslateInterface } from "@/components/features/translate/TranslateInterface"
import { RegexHelper } from "@/components/features/regex/RegexHelper"
import { LinuxCommandAgent } from "@/components/features/linux/LinuxCommandAgent"
import { ApaReferenceGenerator } from "@/components/features/apa/ApaReferenceGenerator"
import { LoginPage } from "@/components/features/auth/LoginPage"
import { SignupPage } from "@/components/features/auth/SignupPage"
import { OtpPage } from "@/components/features/auth/OtpPage"
import { FlashcardGenerator } from "@/components/features/flashcard/FlashcardGenerator"
import { FlashcardViewer } from "@/components/features/flashcard/FlashcardViewer"
import { BoyToGirl } from "@/components/features/boy-to-girl/BoyToGirl"
import { LectureMode } from "@/components/features/lecture/LectureMode"
import { AdminDashboard } from "@/components/features/admin/AdminDashboard"
import { NotFound } from "@/components/layout/NotFound"

// Menu items grouped by category
const menuGroups = [
  {
    label: "Writing Tools",
    items: [
      { id: "document", title: "Document Tools", icon: FileText, href: "/document" },
      { id: "word-finder", title: "Word Finder", icon: BookOpen, href: "/word-finder" },
      { id: "apa-reference", title: "APA Reference", icon: GraduationCap, href: "/apa-reference" },
    ],
  },
  {
    label: "Study Tools",
    items: [
      { id: "flashcard", title: "Flashcard Generator", icon: Layers, href: "/flashcard" },
      { id: "lecture", title: "Lecture Mode 🎓", icon: Mic, href: "/lecture" },
    ],
  },
  {
    label: "Fun Tools",
    items: [
      { id: "boy-to-girl", title: "Boy to Girl 🎀", icon: Sparkles, href: "/boy-to-girl" },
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
  "/flashcard": "Flashcard Generator",
  "/lecture": "Lecture Mode",
  "/boy-to-girl": "Boy to Girl",
  "/history": "History",
  "/settings": "Settings",
  "/login": "Login",
  "/signup": "Sign Up",
  "/otp": "Verify OTP",
  "/admin": "Admin Dashboard",
}

function getPageTitle(pathname: string): string {
  // Handle dynamic routes
  if (pathname.startsWith("/flashcard/")) {
    return "Study Flashcards"
  }
  return routeTitles[pathname] || "Page Not Found"
}

function SidebarContentWrapper() {
  const location = useLocation()
  const currentPath = location.pathname
  
  return (
    <SidebarContent>
      {/* Logo - clickable to home */}
      <Link to="/" className="block px-4 py-4 border-b border-border hover:bg-accent transition-colors">
        <h2 className="text-lg font-bold">LK AI</h2>
      </Link>
      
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
    // After successful login, go to home
    navigate("/")
  }} />
}

function SignupPageWrapper() {
  const navigate = useNavigate()
  return <SignupPage onNavigate={(section) => {
    if (section === "login") {
      navigate("/login")
      return
    }
    // After successful signup, go to home
    navigate("/")
  }} />
}

function SidebarFooterContent() {
  const { user, isAuthenticated, logout } = useAuth()
  const location = useLocation()
  const currentPath = location.pathname
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate("/")
  }

  if (isAuthenticated && user) {
    return (
      <SidebarFooter>
        <SidebarMenu>
          {/* Admin links for admin users */}
          {user.is_admin && (
            <>
              <SidebarMenuItem>
                <SidebarMenuButton 
                  asChild
                  isActive={currentPath === "/settings"}
                >
                  <Link to="/settings">
                    <Settings className="h-4 w-4" />
                    <span>System Settings</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton 
                  asChild
                  isActive={currentPath === "/admin"}
                >
                  <Link to="/admin">
                    <Shield className="h-4 w-4" />
                    <span>Admin Dashboard</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </>
          )}
          <SidebarMenuItem>
            <div className="flex items-center gap-2 px-2 py-1.5 text-sm">
              <UserRound className="h-4 w-4" />
              <span className="truncate">{user.display_name || user.email}</span>
              {user.is_admin && (
                <span className="rounded-full bg-primary/20 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                  Admin
                </span>
              )}
            </div>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    )
  }

  return (
    <SidebarFooter>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton 
            asChild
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
  )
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
      <Sidebar>
        <SidebarContentWrapper />
        <SidebarFooterContent />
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
            <Route path="/flashcard" element={<FlashcardGenerator />} />
            <Route path="/flashcard/:id" element={<FlashcardViewer />} />
            <Route path="/lecture" element={<LectureMode />} />
            <Route path="/boy-to-girl" element={<BoyToGirl />} />
            <Route path="/history" element={<HistoryList />} />
            <Route path="/settings" element={<AdminSettings />} />
            <Route path="/admin" element={<AdminDashboard />} />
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
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  )
}
