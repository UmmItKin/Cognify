import { Code2, FileText } from "lucide-vue-next"

export const menuGroups = [
  {
    label: "Writing Tools",
    items: [
      { id: "document", title: "Document Tools", icon: FileText, href: "/document" },
      { id: "practice", title: "Node.js Practice", icon: Code2, href: "/practice" },
    ],
  },
]

const routeTitles: Record<string, string> = {
  "/": "Cognify",
  "/document": "Document Tools",
  "/practice": "Node.js Practice",
  "/settings": "Settings",
  "/login": "Login",
  "/signup": "Sign Up",
}

export function getPageTitle(pathname: string): string {
  return routeTitles[pathname] || "Page Not Found"
}
