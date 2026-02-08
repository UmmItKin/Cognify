import { Icon } from "@iconify/react"

export function Footer() {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="border-t border-border mt-auto">
      <div className="px-4 py-6">
        <div className="flex items-center justify-center">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Icon icon="mdi:copyright" className="size-4" />
            <span>{currentYear} Cognify. All rights reserved.</span>
          </div>
        </div>
      </div>
    </footer>
  )
}