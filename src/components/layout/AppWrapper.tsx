import type { ReactNode } from "react"
import { FileText, Settings, History, BookOpen, Languages, Regex, Terminal, GraduationCap, UserRound, Layers, Sparkles, Mic, LogOut, Shield, ChevronUp, CreditCard, ClipboardList } from "lucide-react"
import { cn } from "@/lib/utils"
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
import { ExamPaperGenerator } from "@/components/features/exam/ExamPaperGenerator"
import { ExamPaperViewer } from "@/components/features/exam/ExamPaperViewer"
import { CheatsheetGenerator } from "@/components/features/cheatsheet/CheatsheetGenerator"
import { CheatsheetEditor } from "@/components/features/cheatsheet/CheatsheetEditor"
import { BoyToGirl } from "@/components/features/boy-to-girl/BoyToGirl"
import { LectureMode } from "@/components/features/lecture/LectureMode"
import { AdminDashboard } from "@/components/features/admin/AdminDashboard"
import { PricingPage } from "@/components/features/pricing/PricingPage"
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
      { id: "cheatsheet", title: "Cheatsheet Generator", icon: BookOpen, href: "/cheatsheet" },
      { id: "flashcard", title: "Flashcard Generator", icon: Layers, href: "/flashcard" },
      { id: "exam-paper", title: "Exam Paper Generator", icon: ClipboardList, href: "/exam-paper" },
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
  "/cheatsheet": "Cheatsheet Generator",
  "/cheatsheet/:id": "Edit Cheatsheet",
  "/flashcard": "Flashcard Generator",
  "/exam-paper": "Exam Paper Generator",
  "/exam-paper/:id": "View Exam Paper",
  "/lecture": "Lecture Mode",
  "/boy-to-girl": "Boy to Girl",
  "/history": "History",
  "/pricing": "Pricing",
  "/settings": "Settings",
  "/login": "Login",
  "/signup": "Sign Up",
  "/otp": "Verify OTP",
  "/admin": "Admin Dashboard",
}

function getPageTitle(pathname: string): string {
  // Handle dynamic routes
  if (pathname.startsWith("/cheatsheet/") && pathname !== "/cheatsheet") {
    return "Edit Cheatsheet"
  }
  if (pathname.startsWith("/flashcard/") && pathname !== "/flashcard") {
    return "Study Flashcards"
  }
  if (pathname.startsWith("/exam-paper/") && pathname !== "/exam-paper") {
    return "View Exam Paper"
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
  const [isOpen, setIsOpen] = useState(false)

  const handleLogout = () => {
    logout()
    navigate("/")
  }

  if (isAuthenticated && user) {
    // Get initials for avatar
    const displayName = user.display_name || user.email
    const initials = displayName
      .split(/[\s@]/)
      .filter(Boolean)
      .slice(0, 2)
      .map(s => s[0]?.toUpperCase())
      .join("")

    return (
      <SidebarFooter className="relative">
        {/* Overlay Menu - positioned above the button */}
        {/* Backdrop to close menu */}
        <div 
          className={`fixed inset-0 z-40 transition-opacity duration-150 ${isOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
          onClick={() => setIsOpen(false)} 
        />
        {/* Menu popup with animation */}
        <div 
          className={`absolute bottom-full left-2 right-2 z-50 mb-2 origin-bottom rounded-lg border bg-card p-1 shadow-lg transition-all duration-150 ease-out ${
            isOpen 
              ? "scale-100 opacity-100" 
              : "pointer-events-none scale-95 opacity-0"
          }`}
        >
          <SidebarMenu>
                {/* Admin links */}
                {user.is_admin && (
                  <>
                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        asChild
                        isActive={currentPath === "/settings"}
                      >
                        <Link to="/settings" onClick={() => setIsOpen(false)}>
                          <Settings className="h-4 w-4" />
                          <span>Settings</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        asChild
                        isActive={currentPath === "/admin"}
                      >
                        <Link to="/admin" onClick={() => setIsOpen(false)}>
                          <Shield className="h-4 w-4" />
                          <span>Admin Dashboard</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </>
                )}
                {/* Pricing */}
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <Link to="/pricing" onClick={() => setIsOpen(false)}>
                      <CreditCard className="h-4 w-4" />
                      <span>Pricing</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {/* History */}
                <SidebarMenuItem>
                  <SidebarMenuButton 
                    asChild
                    isActive={currentPath === "/history"}
                  >
                    <Link to="/history" onClick={() => setIsOpen(false)}>
                      <History className="h-4 w-4" />
                      <span>History</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {/* Separator */}
                <SidebarSeparator />
                {/* Logout */}
                <SidebarMenuItem>
                  <SidebarMenuButton onClick={() => { setIsOpen(false); handleLogout(); }}>
                    <LogOut className="h-4 w-4" />
                    <span>Log out</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </div>
        
        {/* User Button (Trigger) - always in same position */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="mx-2 flex items-center gap-2 rounded-lg border bg-card p-2 transition-colors hover:bg-accent"
        >
          {/* Avatar */}
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
            {initials}
          </div>
          {/* Name + Plan */}
          <div className="flex flex-1 flex-col items-start overflow-hidden">
            <span className="w-full truncate text-left text-sm font-medium">
              {displayName}
            </span>
            <span className={cn(
              "text-xs",
              user.is_admin ? "text-purple-400" : "text-green-400"
            )}>
              {user.is_admin ? "Unlimited Plan" : "Free Plan"}
            </span>
          </div>
          {/* Chevron */}
          <ChevronUp className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "" : "rotate-180"}`} />
        </button>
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
            <Route path="/cheatsheet" element={<CheatsheetGenerator />} />
            <Route path="/cheatsheet/:id" element={<CheatsheetEditor />} />
            <Route path="/flashcard" element={<FlashcardGenerator />} />
            <Route path="/flashcard/:id" element={<FlashcardViewer />} />
            <Route path="/exam-paper" element={<ExamPaperGenerator />} />
            <Route path="/exam-paper/:id" element={<ExamPaperViewer />} />
            <Route path="/lecture" element={<LectureMode />} />
            <Route path="/boy-to-girl" element={<BoyToGirl />} />
            <Route path="/history" element={<HistoryList />} />
            <Route path="/pricing" element={<PricingPage />} />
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
