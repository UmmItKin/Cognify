import { FileText, Settings, History, BookOpen, Regex, Terminal, GraduationCap, UserRound, Layers, Mic, LogOut, Shield, CreditCard, ClipboardList } from "lucide-react"

// Menu items grouped by category
export const menuGroups = [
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
      { id: "exam-paper", title: "Exam Paper Generator", icon: ClipboardList, href: "/exam-paper" },
      { id: "lecture", title: "Lecture Mode 🎓", icon: Mic, href: "/lecture" },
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
    label: "You",
    items: [
      { id: "history", title: "History", icon: History, href: "/history" },
    ],
  },
]

// Flatten for route lookups
export const allMenuItems = menuGroups.flatMap(group => group.items)

export const routeTitles: Record<string, string> = {
  "/": "Cognify",
  "/document": "Document Tools",
  "/word-finder": "Word Alternatives Finder",
  "/regex-helper": "Regex Helper",
  "/linux-command": "GNU/Linux Command Helper",
  "/apa-reference": "APA 7th Reference Generator",
  "/flashcard": "Flashcard Generator",
  "/flashcard/:id": "Study Flashcards",
  "/exam-paper": "Exam Paper Generator",
  "/exam-paper/:id": "View Exam Paper",
  "/lecture": "Lecture Mode",
  "/history": "History",
  "/pricing": "Pricing",
  "/settings": "Settings",
  "/login": "Login",
  "/signup": "Sign Up",
  "/otp": "Verify OTP",
  "/admin": "Admin Dashboard",
}

export function getPageTitle(pathname: string): string {
  // Handle dynamic routes
  if (pathname.startsWith("/flashcard/") && pathname !== "/flashcard") {
    return "Study Flashcards"
  }
  if (pathname.startsWith("/exam-paper/") && pathname !== "/exam-paper") {
    return "View Exam Paper"
  }
  return routeTitles[pathname] || "Page Not Found"
}
