import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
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
import { Icon } from "@iconify/react"
import { toast } from "sonner"
import { useNavigate } from "react-router-dom"
import { isAuthenticated, getStoredUser } from "@/lib/api/auth"
import {
  getAdminStats,
  getAdminUsers,
  deleteAdminUser,
  type AdminStats,
  type UserSummary,
} from "@/lib/api/admin"

interface StatCardProps {
  title: string
  value: number | string
  icon: string
  description?: string
  trend?: { value: number; label: string }
}

function StatCard({ title, value, icon, description, trend }: StatCardProps) {
  return (
    <div className="rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="text-3xl font-bold">{value}</p>
          {description && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        <div className="rounded-full bg-primary/10 p-3">
          <Icon icon={icon} className="size-6 text-primary" />
        </div>
      </div>
      {trend && (
        <div className="mt-4 flex items-center gap-1 text-sm">
          <Icon
            icon={trend.value >= 0 ? "lucide:trending-up" : "lucide:trending-down"}
            className={`size-4 ${trend.value >= 0 ? "text-green-500" : "text-red-500"}`}
          />
          <span className={trend.value >= 0 ? "text-green-500" : "text-red-500"}>
            {trend.value >= 0 ? "+" : ""}{trend.value}
          </span>
          <span className="text-muted-foreground">{trend.label}</span>
        </div>
      )}
    </div>
  )
}

export function AdminDashboard() {
  const navigate = useNavigate()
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

  const USERS_PER_PAGE = 10

  // Check admin access
  useEffect(() => {
    const user = getStoredUser()
    if (!isAuthenticated() || !user?.is_admin) {
      toast.error("Admin access required")
      navigate("/")
    }
  }, [navigate])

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

  // Initial load
  useEffect(() => {
    const init = async () => {
      setIsLoading(true)
      await Promise.all([loadStats(), loadUsers(0)])
      setIsLoading(false)
    }
    init()
  }, [loadStats, loadUsers])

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

  if (isLoading) {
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

      {/* Delete User Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>確定要刪除此用戶？</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>
                你即將刪除用戶 <span className="font-medium text-foreground">{userToDelete?.email}</span>
              </p>
              <p className="text-destructive">
                此操作會永久刪除該用戶的所有數據，包括所有 flashcard sets 和 flashcards。此操作無法撤銷。
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteUser}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <>
                  <Spinner className="mr-2 size-4" />
                  刪除中...
                </>
              ) : (
                <>
                  <Icon icon="lucide:trash-2" className="mr-2 size-4" />
                  確認刪除
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
