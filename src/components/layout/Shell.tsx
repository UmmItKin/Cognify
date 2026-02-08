import { type ReactNode, useState } from "react"
import { Settings, History, LogOut, Shield, ChevronUp, CreditCard, UserRound } from "lucide-react"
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
import { AuthProvider, useAuth } from "@/hooks/use-auth"
import { menuGroups, getPageTitle } from "@/config/menu"

interface ShellProps {
  children: ReactNode
  currentPath?: string
}

function SidebarContentWrapper({ currentPath = "/" }: { currentPath: string }) {
  return (
    <SidebarContent>
      {/* Logo - clickable to home */}
      <a href="/" className="block px-4 py-4 border-b border-border hover:bg-accent transition-colors">
        <h2 className="text-lg font-bold">Cognify</h2>
      </a>
      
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
                      <a href={item.href}>
                        <item.icon />
                        <span>{item.title}</span>
                      </a>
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

function SidebarFooterContent({ currentPath = "/" }: { currentPath: string }) {
  const { user, isAuthenticated, logout } = useAuth()
  const [isOpen, setIsOpen] = useState(false)

  const handleLogout = () => {
    logout()
    window.location.href = "/"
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
                        <a href="/settings" onClick={() => setIsOpen(false)}>
                          <Settings className="h-4 w-4" />
                          <span>Settings</span>
                        </a>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        asChild
                        isActive={currentPath === "/admin"}
                      >
                        <a href="/admin" onClick={() => setIsOpen(false)}>
                          <Shield className="h-4 w-4" />
                          <span>Admin Dashboard</span>
                        </a>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </>
                )}
                {/* Pricing */}
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <a href="/pricing" onClick={() => setIsOpen(false)}>
                      <CreditCard className="h-4 w-4" />
                      <span>Pricing</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {/* History */}
                <SidebarMenuItem>
                  <SidebarMenuButton 
                    asChild
                    isActive={currentPath === "/history"}
                  >
                    <a href="/history" onClick={() => setIsOpen(false)}>
                      <History className="h-4 w-4" />
                      <span>History</span>
                    </a>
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
            <a href="/login">
              <UserRound />
              <span>Login</span>
            </a>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
  )
}

function InnerShell({ children, currentPath = "/" }: ShellProps) {
  const [open, setOpen] = useState(false)
  const title = getPageTitle(currentPath)

  return (
    <SidebarProvider 
      open={open}
      onOpenChange={setOpen}
    >
      <Sidebar>
        <SidebarContentWrapper currentPath={currentPath} />
        <SidebarFooterContent currentPath={currentPath} />
      </Sidebar>
      <SidebarInset className="flex flex-col min-h-screen">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger />
          <h1 className="text-lg font-semibold">{title}</h1>
        </header>
        <div className="flex flex-1 flex-col gap-4 p-4">
          {children}
        </div>
        <Footer />
      </SidebarInset>
      <Toaster position="bottom-right" richColors theme="dark" />
    </SidebarProvider>
  )
}

export function Shell({ children, currentPath }: ShellProps) {
  return (
    <AuthProvider>
      <InnerShell currentPath={currentPath}>
        {children}
      </InnerShell>
    </AuthProvider>
  )
}
