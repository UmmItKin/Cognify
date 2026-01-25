import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Icon } from "@iconify/react"
import { toast } from "sonner"
import { isAuthenticated, getStoredUser } from "@/lib/api/auth"
import {
  getAdminStats,
  getAdminUsers,
  deleteAdminUser,
  updateUserAdmin,
  getInviteCodes,
  createInviteCode,
  updateInviteCode,
  deleteInviteCode,
  type AdminStats,
  type UserSummary,
  type InviteCode,
} from "@/lib/api/admin"
import { AuthProvider } from "@/hooks/use-auth"

// StatCard component for displaying statistics
function StatCard({
  title,
  value,
  icon,
  description,
  trend,
}: {
  title: string
  value: number | string
  icon: string
  description?: string
  trend?: { value: number; label: string }
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{title}</span>
        <Icon icon={icon} className="size-5 text-muted-foreground" />
      </div>
      <div className="mt-2">
        <span className="text-2xl font-bold">{value}</span>
        {trend && (
          <span className="ml-2 text-sm text-green-500">
            +{trend.value} {trend.label}
          </span>
        )}
      </div>
      {description && (
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      )}
    </div>
  )
}

function AdminDashboardContent() {
  const [isClient, setIsClient] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [users, setUsers] = useState<UserSummary[]>([])
  const [usersTotal, setUsersTotal] = useState(0)
  const [usersPage, setUsersPage] = useState(0)
  const [isLoadingUsers, setIsLoadingUsers] = useState(false)
  
  // Delete dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [userToDelete, setUserToDelete] = useState<{ id: string; email: string } | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [togglingAdminUserId, setTogglingAdminUserId] = useState<string | null>(null)

  // Admin toggle confirmation dialog state
  const [adminDialogOpen, setAdminDialogOpen] = useState(false)
  const [userToToggleAdmin, setUserToToggleAdmin] = useState<{ id: string; email: string; isAdmin: boolean } | null>(null)

  // Invite code state
  const [inviteCodes, setInviteCodes] = useState<InviteCode[]>([])
  const [isLoadingInviteCodes, setIsLoadingInviteCodes] = useState(false)
  const [createCodeDialogOpen, setCreateCodeDialogOpen] = useState(false)
  const [editCodeDialogOpen, setEditCodeDialogOpen] = useState(false)
  const [deleteCodeDialogOpen, setDeleteCodeDialogOpen] = useState(false)
  const [codeToDelete, setCodeToDelete] = useState<InviteCode | null>(null)
  const [codeToEdit, setCodeToEdit] = useState<InviteCode | null>(null)
  const [isDeletingCode, setIsDeletingCode] = useState(false)
  const [isCreatingCode, setIsCreatingCode] = useState(false)
  const [isUpdatingCode, setIsUpdatingCode] = useState(false)
  const [newCode, setNewCode] = useState({ code: "", description: "", max_uses: 0 })
  const [editCode, setEditCode] = useState({ description: "", max_uses: 0, is_active: true })
  const [createdCodeResult, setCreatedCodeResult] = useState<string | null>(null)

  const USERS_PER_PAGE = 10

  useEffect(() => {
    setIsClient(true)
  }, [])

  useEffect(() => {
    if (!isClient) return
    
    const user = getStoredUser()
    if (!isAuthenticated() || !user?.is_admin) {
      toast.error("Admin access required")
      window.location.href = "/"
    }
  }, [isClient])

  // Load stats
  const loadStats = useCallback(async () => {
    try {
      const data = await getAdminStats()
      setStats(data)
    } catch (error) {
      toast.error("Failed to load statistics", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    }
  }, [])

  // Load users
  const loadUsers = useCallback(async (page: number) => {
    setIsLoadingUsers(true)
    try {
      const data = await getAdminUsers(USERS_PER_PAGE, page * USERS_PER_PAGE)
      setUsers(data.users || [])
      setUsersTotal(data.total)
    } catch (error) {
      toast.error("Failed to load users", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsLoadingUsers(false)
    }
  }, [])

  // Load invite codes
  const loadInviteCodes = useCallback(async () => {
    setIsLoadingInviteCodes(true)
    try {
      const data = await getInviteCodes()
      setInviteCodes(data.invite_codes || [])
    } catch (error) {
      toast.error("Failed to load invite codes", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsLoadingInviteCodes(false)
    }
  }, [])

  // Initial load (only after client is ready and auth verified)
  useEffect(() => {
    if (!isClient) return
    
    const user = getStoredUser()
    if (!isAuthenticated() || !user?.is_admin) return
    
    const init = async () => {
      setIsLoading(true)
      await Promise.all([loadStats(), loadUsers(0), loadInviteCodes()])
      setIsLoading(false)
    }
    init()
  }, [isClient, loadStats, loadUsers, loadInviteCodes])

  // Handle page change
  const handlePageChange = (newPage: number) => {
    setUsersPage(newPage)
    loadUsers(newPage)
  }

  // Open delete confirmation dialog
  const openDeleteDialog = (userId: string, email: string) => {
    const currentUser = getStoredUser()
    if (currentUser?.id === userId) {
      toast.error("Cannot delete your own account")
      return
    }
    setUserToDelete({ id: userId, email })
    setDeleteDialogOpen(true)
  }

  // Confirm delete user
  const confirmDeleteUser = async () => {
    if (!userToDelete) return

    setIsDeleting(true)
    try {
      await deleteAdminUser(userToDelete.id)
      toast.success("User deleted successfully")
      setDeleteDialogOpen(false)
      setUserToDelete(null)
      // Refresh data
      loadStats()
      loadUsers(usersPage)
    } catch (error) {
      toast.error("Failed to delete user", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsDeleting(false)
    }
  }

  // Open confirmation dialog for admin toggle
  const openAdminToggleDialog = (userId: string, email: string, currentIsAdmin: boolean) => {
    const currentUser = getStoredUser()
    if (currentUser?.id === userId) {
      toast.error("Cannot modify your own admin status")
      return
    }
    setUserToToggleAdmin({ id: userId, email, isAdmin: currentIsAdmin })
    setAdminDialogOpen(true)
  }

  // Confirm and toggle user admin status
  const confirmToggleAdmin = async () => {
    if (!userToToggleAdmin) return

    const { id: userId, isAdmin: currentIsAdmin } = userToToggleAdmin

    setAdminDialogOpen(false)
    setTogglingAdminUserId(userId)
    try {
      await updateUserAdmin(userId, !currentIsAdmin)
      toast.success(currentIsAdmin ? "Admin privileges removed" : "Admin privileges granted")
      // Update local state - also update promoted_by if granting admin
      const currentUser = getStoredUser()
      setUsers(prev => prev.map(u => 
        u.id === userId ? { 
          ...u, 
          is_admin: !currentIsAdmin,
          promoted_by: !currentIsAdmin ? currentUser?.id || null : null
        } : u
      ))
    } catch (error) {
      toast.error("Failed to update admin status", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setTogglingAdminUserId(null)
      setUserToToggleAdmin(null)
    }
  }

  // Invite Code CRUD functions
  const handleCreateCode = async () => {
    if (!newCode.code.trim()) {
      toast.error("Please enter an invite code")
      return
    }
    if (newCode.code.length < 4) {
      toast.error("Invite code must be at least 4 characters")
      return
    }

    setIsCreatingCode(true)
    try {
      const result = await createInviteCode(
        newCode.code,
        newCode.description,
        newCode.max_uses
      )
      toast.success("Invite code created successfully")
      setCreatedCodeResult(result.code)
      setNewCode({ code: "", description: "", max_uses: 0 })
      loadInviteCodes()
    } catch (error) {
      toast.error("Failed to create invite code", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsCreatingCode(false)
    }
  }

  const openEditCodeDialog = (code: InviteCode) => {
    setCodeToEdit(code)
    setEditCode({
      description: code.description || "",
      max_uses: code.max_uses,
      is_active: code.is_active,
    })
    setEditCodeDialogOpen(true)
  }

  const handleUpdateCode = async () => {
    if (!codeToEdit) return

    setIsUpdatingCode(true)
    try {
      await updateInviteCode(codeToEdit.id, {
        description: editCode.description || undefined,
        max_uses: editCode.max_uses,
        is_active: editCode.is_active,
      })
      toast.success("Invite code updated successfully")
      setEditCodeDialogOpen(false)
      setCodeToEdit(null)
      loadInviteCodes()
    } catch (error) {
      toast.error("Failed to update invite code", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsUpdatingCode(false)
    }
  }

  const openDeleteCodeDialog = (code: InviteCode) => {
    setCodeToDelete(code)
    setDeleteCodeDialogOpen(true)
  }

  const confirmDeleteCode = async () => {
    if (!codeToDelete) return

    setIsDeletingCode(true)
    try {
      await deleteInviteCode(codeToDelete.id)
      toast.success("Invite code deleted successfully")
      setDeleteCodeDialogOpen(false)
      setCodeToDelete(null)
      loadInviteCodes()
    } catch (error) {
      toast.error("Failed to delete invite code", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsDeletingCode(false)
    }
  }

  // Show loading while waiting for client hydration or data loading
  if (!isClient || isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-8" />
      </div>
    )
  }

  const totalPages = Math.ceil(usersTotal / USERS_PER_PAGE)

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <p className="text-muted-foreground">
            Overview of your application statistics
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            loadStats()
            loadUsers(usersPage)
            loadInviteCodes()
          }}
        >
          <Icon icon="lucide:refresh-cw" className="mr-2 size-4" />
          Refresh
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Users"
          value={stats?.total_users ?? 0}
          icon="lucide:users"
          trend={{
            value: stats?.users_this_week ?? 0,
            label: "this week",
          }}
        />
        <StatCard
          title="Flashcard Sets"
          value={stats?.total_flashcard_sets ?? 0}
          icon="lucide:layers"
          description="Total sets created"
        />
        <StatCard
          title="Total Cards"
          value={stats?.total_cards ?? 0}
          icon="lucide:credit-card"
          description="Individual flashcards"
        />
        <StatCard
          title="New Today"
          value={stats?.users_today ?? 0}
          icon="lucide:user-plus"
          description="Users registered today"
        />
      </div>

      {/* Growth Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-green-500/10 p-2">
              <Icon icon="lucide:calendar" className="size-5 text-green-500" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Today</p>
              <p className="text-xl font-semibold">{stats?.users_today ?? 0} users</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-blue-500/10 p-2">
              <Icon icon="lucide:calendar-days" className="size-5 text-blue-500" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">This Week</p>
              <p className="text-xl font-semibold">{stats?.users_this_week ?? 0} users</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-purple-500/10 p-2">
              <Icon icon="lucide:calendar-range" className="size-5 text-purple-500" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">This Month</p>
              <p className="text-xl font-semibold">{stats?.users_this_month ?? 0} users</p>
            </div>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border bg-card">
        <div className="border-b p-4">
          <h2 className="text-lg font-semibold">Recent Users</h2>
          <p className="text-sm text-muted-foreground">
            {usersTotal} total users
          </p>
        </div>

        {isLoadingUsers ? (
          <div className="flex items-center justify-center p-8">
            <Spinner className="size-6" />
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-8 text-muted-foreground">
            <Icon icon="lucide:users" className="size-12 opacity-50" />
            <p>No users found</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b bg-muted/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-medium">User</th>
                    <th className="px-4 py-3 text-left text-sm font-medium">Email</th>
                    <th className="px-4 py-3 text-center text-sm font-medium">Role</th>
                    <th className="px-4 py-3 text-center text-sm font-medium">Sets</th>
                    <th className="px-4 py-3 text-center text-sm font-medium">Cards</th>
                    <th className="px-4 py-3 text-left text-sm font-medium">Joined</th>
                    <th className="px-4 py-3 text-center text-sm font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {users.map((user) => {
                    const currentUser = getStoredUser()
                    const isCurrentUser = currentUser?.id === user.id
                    const isSuperAdmin = user.is_super_admin
                    const isAdmin = user.is_admin
                    // Permission logic:
                    // - Super Admin can modify anyone (except self)
                    // - Admin can grant admin to anyone
                    // - Admin can only revoke admin from users they promoted
                    const isSuperAdminUser = currentUser?.is_super_admin
                    const canRevokeAdmin = isSuperAdminUser || user.promoted_by === currentUser?.id
                    const canModifyUser = !isSuperAdmin && (isSuperAdminUser || !isAdmin || canRevokeAdmin)
                    
                    return (
                    <tr key={user.id} className="hover:bg-muted/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary">
                            {user.display_name?.[0]?.toUpperCase() || user.email[0].toUpperCase()}
                          </div>
                          <span className="font-medium">
                            {user.display_name || "No name"}
                          </span>
                          {isCurrentUser && (
                            <span className="rounded-full bg-primary/20 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                              You
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {user.email}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {isSuperAdmin ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-500">
                            <Icon icon="lucide:crown" className="size-3" />
                            Super
                          </span>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isCurrentUser || !canModifyUser || togglingAdminUserId === user.id}
                            onClick={() => openAdminToggleDialog(user.id, user.email, isAdmin)}
                            className={isAdmin 
                              ? "text-purple-500 hover:text-purple-600 hover:bg-purple-500/10" 
                              : "text-muted-foreground hover:text-foreground"
                            }
                            title={
                              isCurrentUser 
                                ? "Cannot modify yourself" 
                                : !canModifyUser 
                                  ? isAdmin 
                                    ? "You can only revoke admin from users you promoted"
                                    : "Cannot modify this user"
                                  : isAdmin 
                                    ? "Remove admin" 
                                    : "Make admin"
                            }
                          >
                            {togglingAdminUserId === user.id ? (
                              <Spinner className="size-4" />
                            ) : (
                              <Icon 
                                icon={isAdmin ? "lucide:shield-check" : "lucide:shield"} 
                                className="size-4" 
                              />
                            )}
                          </Button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center rounded-full bg-blue-500/10 px-2 py-1 text-xs font-medium text-blue-500">
                          {user.flashcard_sets}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center rounded-full bg-green-500/10 px-2 py-1 text-xs font-medium text-green-500">
                          {user.total_cards}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {new Date(user.created_at).toLocaleDateString("zh-TW", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isCurrentUser}
                          onClick={() => openDeleteDialog(user.id, user.email)}
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          title={isCurrentUser ? "Cannot delete yourself" : "Delete user"}
                        >
                          <Icon icon="lucide:trash-2" className="size-4" />
                        </Button>
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t p-4">
                <p className="text-sm text-muted-foreground">
                  Showing {usersPage * USERS_PER_PAGE + 1} to{" "}
                  {Math.min((usersPage + 1) * USERS_PER_PAGE, usersTotal)} of{" "}
                  {usersTotal}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={usersPage === 0}
                    onClick={() => handlePageChange(usersPage - 1)}
                  >
                    <Icon icon="lucide:chevron-left" className="size-4" />
                  </Button>
                  <span className="text-sm">
                    Page {usersPage + 1} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={usersPage >= totalPages - 1}
                    onClick={() => handlePageChange(usersPage + 1)}
                  >
                    <Icon icon="lucide:chevron-right" className="size-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Invite Codes Section */}
      <div className="rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b p-4">
          <div>
            <h2 className="text-lg font-semibold">Invite Codes</h2>
            <p className="text-sm text-muted-foreground">
              Manage registration invite codes
            </p>
          </div>
          <Button onClick={() => setCreateCodeDialogOpen(true)}>
            <Icon icon="lucide:plus" className="mr-2 size-4" />
            New Code
          </Button>
        </div>

        {isLoadingInviteCodes ? (
          <div className="flex items-center justify-center p-8">
            <Spinner className="size-6" />
          </div>
        ) : inviteCodes.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-8 text-muted-foreground">
            <Icon icon="lucide:ticket" className="size-12 opacity-50" />
            <p>No invite codes found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="px-4 py-3 text-left text-sm font-medium">Code</th>
                  <th className="px-4 py-3 text-left text-sm font-medium">Description</th>
                  <th className="px-4 py-3 text-center text-sm font-medium">Usage</th>
                  <th className="px-4 py-3 text-center text-sm font-medium">Status</th>
                  <th className="px-4 py-3 text-left text-sm font-medium">Created</th>
                  <th className="px-4 py-3 text-center text-sm font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {inviteCodes.map((code) => (
                  <tr key={code.id} className="hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="rounded-full bg-primary/10 p-2">
                          <Icon icon="lucide:ticket" className="size-4 text-primary" />
                        </div>
                        <code className="rounded bg-muted px-2 py-1 font-mono text-sm">
                          {code.code_hint || "???***"}
                        </code>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {code.description || "-"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex items-center rounded-full bg-blue-500/10 px-2 py-1 text-xs font-medium text-blue-500">
                        {code.current_uses} / {code.max_uses === 0 ? "∞" : code.max_uses}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
                          code.is_active
                            ? "bg-green-500/10 text-green-500"
                            : "bg-red-500/10 text-red-500"
                        }`}
                      >
                        {code.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {new Date(code.created_at).toLocaleDateString("zh-TW", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditCodeDialog(code)}
                          title="Edit invite code"
                        >
                          <Icon icon="lucide:pencil" className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openDeleteCodeDialog(code)}
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          title="Delete invite code"
                        >
                          <Icon icon="lucide:trash-2" className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Admin Toggle Confirmation Dialog */}
      <AlertDialog open={adminDialogOpen} onOpenChange={setAdminDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {userToToggleAdmin?.isAdmin ? "移除管理員權限？" : "授予管理員權限？"}
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>
                你即將{userToToggleAdmin?.isAdmin ? "移除" : "授予"} <span className="font-medium text-foreground">{userToToggleAdmin?.email}</span> 的管理員權限。
              </p>
              {!userToToggleAdmin?.isAdmin && (
                <p className="text-amber-500">
                  ⚠️ 管理員擁有管理用戶、邀請碼和系統設置的權限。請確保你信任此用戶。
                </p>
              )}
              {userToToggleAdmin?.isAdmin && (
                <p className="text-muted-foreground">
                  此用戶將失去所有管理員功能的存取權限。
                </p>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmToggleAdmin}
              className={userToToggleAdmin?.isAdmin 
                ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                : "bg-purple-600 text-white hover:bg-purple-700"
              }
            >
              <Icon 
                icon={userToToggleAdmin?.isAdmin ? "lucide:shield-off" : "lucide:shield-check"} 
                className="mr-2 size-4" 
              />
              {userToToggleAdmin?.isAdmin ? "移除權限" : "授予權限"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete User Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to delete this user?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>
                You are about to delete the user <span className="font-medium text-foreground">{userToDelete?.email}</span>
              </p>
              <p className="text-destructive">
                This action will permanently delete all data associated with this user, including all flashcard sets and flashcards. This action cannot be undone.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteUser}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <>
                  <Spinner className="mr-2 size-4" />
                  Deleting...
                </>
              ) : (
                <>
                  <Icon icon="lucide:trash-2" className="mr-2 size-4" />
                  Confirm Delete
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Create Invite Code Dialog */}
      <Dialog open={createCodeDialogOpen} onOpenChange={(open) => {
        setCreateCodeDialogOpen(open)
        if (!open) {
          setCreatedCodeResult(null)
          setNewCode({ code: "", description: "", max_uses: 0 })
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Invite Code</DialogTitle>
            <DialogDescription>
              Create a new invite code for user registration. The invite code will be securely hashed and stored.
            </DialogDescription>
          </DialogHeader>
          
          {createdCodeResult ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-green-500/20 bg-green-500/10 p-4">
                <div className="flex items-center gap-2 text-green-500">
                  <Icon icon="lucide:check-circle" className="size-5" />
                  <span className="font-medium">Invite Code Created Successfully!</span>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  Please copy this invite code immediately. It will not be shown again after closing.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-lg border bg-muted p-3">
                <code className="flex-1 font-mono text-lg">{createdCodeResult}</code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(createdCodeResult)
                    toast.success("已複製到剪貼簿")
                  }}
                >
                  <Icon icon="lucide:copy" className="size-4" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="newCode">Invite Code *</Label>
                <Input
                  id="newCode"
                  value={newCode.code}
                  onChange={(e) => setNewCode({ ...newCode, code: e.target.value })}
                  placeholder="e.g., WELCOME2025"
                  disabled={isCreatingCode}
                />
                <p className="text-xs text-muted-foreground">
                  At least 4 characters. It is recommended to use a combination of uppercase letters and numbers.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="newCodeDescription">Description</Label>
                <Input
                  id="newCodeDescription"
                  value={newCode.description}
                  onChange={(e) => setNewCode({ ...newCode, description: e.target.value })}
                  placeholder="e.g., For early users only"
                  disabled={isCreatingCode}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newCodeMaxUses">Maximum Uses</Label>
                <Input
                  id="newCodeMaxUses"
                  type="number"
                  min="0"
                  value={newCode.max_uses}
                  onChange={(e) => setNewCode({ ...newCode, max_uses: parseInt(e.target.value) || 0 })}
                  disabled={isCreatingCode}
                />
                <p className="text-xs text-muted-foreground">
                  Set to 0 for unlimited uses.
                </p>
              </div>
            </div>
          )}

          <DialogFooter>
            {createdCodeResult ? (
              <Button onClick={() => {
                setCreateCodeDialogOpen(false)
                setCreatedCodeResult(null)
                setNewCode({ code: "", description: "", max_uses: 0 })
              }}>
                Completed
              </Button>
            ) : (
              <>
                <Button
                  variant="outline"
                  onClick={() => setCreateCodeDialogOpen(false)}
                  disabled={isCreatingCode}
                >
                  Cancel
                </Button>
                <Button onClick={handleCreateCode} disabled={isCreatingCode}>
                  {isCreatingCode ? (
                    <>
                      <Spinner className="mr-2 size-4" />
                      Creating...
                    </>
                  ) : (
                    "Create Invite Code"
                  )}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Invite Code Dialog */}
      <Dialog open={editCodeDialogOpen} onOpenChange={setEditCodeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Invite Code</DialogTitle>
            <DialogDescription>
              Modify the settings of the invite code. Note: The invite code itself cannot be changed.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="editCodeDescription">Description</Label>
              <Input
                id="editCodeDescription"
                value={editCode.description}
                onChange={(e) => setEditCode({ ...editCode, description: e.target.value })}
                placeholder="e.g., For early users only"
                disabled={isUpdatingCode}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editCodeMaxUses">Maximum Uses</Label>
              <Input
                id="editCodeMaxUses"
                type="number"
                min="0"
                value={editCode.max_uses}
                onChange={(e) => setEditCode({ ...editCode, max_uses: parseInt(e.target.value) || 0 })}
                disabled={isUpdatingCode}
              />
              <p className="text-xs text-muted-foreground">
                Set to 0 for unlimited uses. Currently used: {codeToEdit?.current_uses ?? 0} times
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="editCodeActive">Status</Label>
              <Button
                id="editCodeActive"
                variant={editCode.is_active ? "default" : "outline"}
                size="sm"
                onClick={() => setEditCode({ ...editCode, is_active: !editCode.is_active })}
                disabled={isUpdatingCode}
              >
                {editCode.is_active ? (
                  <>
                    <Icon icon="lucide:check" className="mr-1 size-4" />
                    Active
                  </>
                ) : (
                  <>
                    <Icon icon="lucide:x" className="mr-1 size-4" />
                    Inactive
                  </>
                )}
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditCodeDialogOpen(false)}
              disabled={isUpdatingCode}
            >
              Cancel
            </Button>
            <Button onClick={handleUpdateCode} disabled={isUpdatingCode}>
              {isUpdatingCode ? (
                <>
                  <Spinner className="mr-2 size-4" />
                  Updating...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Invite Code Confirmation Dialog */}
      <AlertDialog open={deleteCodeDialogOpen} onOpenChange={setDeleteCodeDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to delete this invite code?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>
                You are about to delete the invite code <span className="font-medium text-foreground">「{codeToDelete?.description || "No Description"}」</span>
              </p>
              <p className="text-muted-foreground">
                This invite code has been used {codeToDelete?.current_uses ?? 0} times. Once deleted, new users will no longer be able to register using this invite code.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingCode}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteCode}
              disabled={isDeletingCode}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingCode ? (
                <>
                  <Spinner className="mr-2 size-4" />
                  Deleting...
                </>
              ) : (
                <>
                  <Icon icon="lucide:trash-2" className="mr-2 size-4" />
                  Confirm Delete
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export function AdminDashboard() {
  return (
    <AuthProvider>
      <AdminDashboardContent />
    </AuthProvider>
  )
}
