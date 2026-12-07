import { FileText } from "lucide-vue-next"

export const menuGroups = [
  {
    label: "Writing Tools",
    items: [
      { id: "document", title: "Document Tools", icon: FileText, href: "/document" },
    ],
  },
]

const routeTitles: Record<string, string> = {
  "/": "Cognify",
  "/document": "Document Tools",
  "/settings": "Settings",
  "/login": "Login",
  "/signup": "Sign Up",
}

export function getPageTitle(pathname: string): string {
  return routeTitles[pathname] || "Page Not Found"
}
