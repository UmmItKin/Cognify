import { FileText } from "lucide-vue-next"

// Menu items grouped by category
export const menuGroups = [
  {
    label: "Writing Tools",
    items: [
      { id: "document", title: "Document Tools", icon: FileText, href: "/document" },
    ],
  },
]

// Flatten for route lookups
const routeTitles: Record<string, string> = {
  "/": "Cognify",
  "/document": "Document Tools",
  "/settings": "Settings",
  "/login": "Login",
  "/signup": "Sign Up",
  "/admin": "Admin Dashboard",
}

export function getPageTitle(pathname: string): string {
  return routeTitles[pathname] || "Page Not Found"
}
