import { FileText, Settings, BookOpen, GraduationCap, UserRound, Layers, LogOut, Shield, CreditCard, ClipboardList } from "lucide-vue-next"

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
    ],
  },
]

// Flatten for route lookups
export const allMenuItems = menuGroups.flatMap(group => group.items)

export const routeTitles: Record<string, string> = {
  "/": "Cognify",
  "/document": "Document Tools",
  "/word-finder": "Word Alternatives Finder",
  "/apa-reference": "APA 7th Reference Generator",
  "/flashcard": "Flashcard Generator",
  "/flashcard/:id": "Study Flashcards",
  "/exam-paper": "Exam Paper Generator",
  "/exam-paper/:id": "View Exam Paper",
  "/pricing": "Pricing",
  "/settings": "Settings",
  "/login": "Login",
  "/signup": "Sign Up",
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
