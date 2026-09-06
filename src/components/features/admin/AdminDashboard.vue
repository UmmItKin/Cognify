<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { toast } from "vue-sonner"
import { Icon } from "@iconify/vue"
import Button from "@/components/ui/Button.vue"
import Input from "@/components/ui/Input.vue"
import Label from "@/components/ui/Label.vue"
import Spinner from "@/components/ui/Spinner.vue"
import AlertDialog from "@/components/ui/AlertDialog.vue"
import AlertDialogAction from "@/components/ui/AlertDialogAction.vue"
import AlertDialogCancel from "@/components/ui/AlertDialogCancel.vue"
import AlertDialogContent from "@/components/ui/AlertDialogContent.vue"
import AlertDialogDescription from "@/components/ui/AlertDialogDescription.vue"
import AlertDialogFooter from "@/components/ui/AlertDialogFooter.vue"
import AlertDialogHeader from "@/components/ui/AlertDialogHeader.vue"
import AlertDialogTitle from "@/components/ui/AlertDialogTitle.vue"
import Dialog from "@/components/ui/Dialog.vue"
import DialogContent from "@/components/ui/DialogContent.vue"
import DialogDescription from "@/components/ui/DialogDescription.vue"
import DialogFooter from "@/components/ui/DialogFooter.vue"
import DialogHeader from "@/components/ui/DialogHeader.vue"
import DialogTitle from "@/components/ui/DialogTitle.vue"
import StatCard from "./StatCard.vue"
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

const USERS_PER_PAGE = 10

const isLoading = ref(true)
const stats = ref<AdminStats | null>(null)
const users = ref<UserSummary[]>([])
const usersTotal = ref(0)
const usersPage = ref(0)
const isLoadingUsers = ref(false)

const deleteDialogOpen = ref(false)
const userToDelete = ref<{ id: string; email: string } | null>(null)
const isDeleting = ref(false)
const togglingAdminUserId = ref<string | null>(null)

const adminDialogOpen = ref(false)
const userToToggleAdmin = ref<{ id: string; email: string; isAdmin: boolean } | null>(null)

const inviteCodes = ref<InviteCode[]>([])
const isLoadingInviteCodes = ref(false)
const createCodeDialogOpen = ref(false)
const editCodeDialogOpen = ref(false)
const deleteCodeDialogOpen = ref(false)
const codeToDelete = ref<InviteCode | null>(null)
const codeToEdit = ref<InviteCode | null>(null)
const isDeletingCode = ref(false)
const isCreatingCode = ref(false)
const isUpdatingCode = ref(false)
const newCode = ref({ code: "", description: "", max_uses: 0 })
const editCode = ref({ description: "", max_uses: 0, is_active: true })
const createdCodeResult = ref<string | null>(null)

const totalPages = computed(() => Math.ceil(usersTotal.value / USERS_PER_PAGE))

const currentUser = computed(() => getStoredUser())

function errMsg(error: unknown) {
  return error instanceof Error ? error.message : "Unknown error"
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("zh-TW", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

/**
 * Permission rules, mirroring the backend:
 *  - nobody may modify a super admin, or themselves
 *  - a super admin may modify anyone else
 *  - an admin may grant admin freely, but may only revoke from users they
 *    promoted (tracked by promoted_by)
 */
function canModify(user: UserSummary) {
  const me = currentUser.value
  if (user.is_super_admin) return false
  if (me?.is_super_admin) return true
  if (!user.is_admin) return true
  return user.promoted_by === me?.id
}

function toggleTitle(user: UserSummary) {
  if (currentUser.value?.id === user.id) return "Cannot modify yourself"
  if (!canModify(user)) {
    return user.is_admin
      ? "You can only revoke admin from users you promoted"
      : "Cannot modify this user"
  }
  return user.is_admin ? "Remove admin" : "Make admin"
}

async function loadStats() {
  try {
    stats.value = await getAdminStats()
  } catch (error) {
    toast.error("Failed to load statistics", { description: errMsg(error) })
  }
}

async function loadUsers(page: number) {
  isLoadingUsers.value = true
  try {
    const data = await getAdminUsers(USERS_PER_PAGE, page * USERS_PER_PAGE)
    users.value = data.users || []
    usersTotal.value = data.total
  } catch (error) {
    toast.error("Failed to load users", { description: errMsg(error) })
  } finally {
    isLoadingUsers.value = false
  }
}

async function loadInviteCodes() {
  isLoadingInviteCodes.value = true
  try {
    const data = await getInviteCodes()
    inviteCodes.value = data.invite_codes || []
  } catch (error) {
    toast.error("Failed to load invite codes", { description: errMsg(error) })
  } finally {
    isLoadingInviteCodes.value = false
  }
}

function refreshAll() {
  loadStats()
  loadUsers(usersPage.value)
  loadInviteCodes()
}

onMounted(async () => {
  const user = getStoredUser()
  if (!isAuthenticated() || !user?.is_admin) {
    toast.error("Admin access required")
    window.location.href = "/"
    return
  }
  isLoading.value = true
  await Promise.all([loadStats(), loadUsers(0), loadInviteCodes()])
  isLoading.value = false
})

function handlePageChange(newPage: number) {
  usersPage.value = newPage
  loadUsers(newPage)
}

function openDeleteDialog(userId: string, email: string) {
  if (currentUser.value?.id === userId) {
    toast.error("Cannot delete your own account")
    return
  }
  userToDelete.value = { id: userId, email }
  deleteDialogOpen.value = true
}

async function confirmDeleteUser() {
  if (!userToDelete.value) return
  isDeleting.value = true
  try {
    await deleteAdminUser(userToDelete.value.id)
    toast.success("User deleted successfully")
    deleteDialogOpen.value = false
    userToDelete.value = null
    loadStats()
    loadUsers(usersPage.value)
  } catch (error) {
    toast.error("Failed to delete user", { description: errMsg(error) })
  } finally {
    isDeleting.value = false
  }
}

function openAdminToggleDialog(userId: string, email: string, isAdmin: boolean) {
  if (currentUser.value?.id === userId) {
    toast.error("Cannot modify your own admin status")
    return
  }
  userToToggleAdmin.value = { id: userId, email, isAdmin }
  adminDialogOpen.value = true
}

async function confirmToggleAdmin() {
  if (!userToToggleAdmin.value) return
  const { id: userId, isAdmin } = userToToggleAdmin.value

  adminDialogOpen.value = false
  togglingAdminUserId.value = userId
  try {
    await updateUserAdmin(userId, !isAdmin)
    toast.success(isAdmin ? "Admin privileges removed" : "Admin privileges granted")
    users.value = users.value.map((u) =>
      u.id === userId
        ? { ...u, is_admin: !isAdmin, promoted_by: !isAdmin ? currentUser.value?.id || null : null }
        : u
    )
  } catch (error) {
    toast.error("Failed to update admin status", { description: errMsg(error) })
  } finally {
    togglingAdminUserId.value = null
    userToToggleAdmin.value = null
  }
}

async function handleCreateCode() {
  if (!newCode.value.code.trim()) {
    toast.error("Please enter an invite code")
    return
  }
  if (newCode.value.code.length < 4) {
    toast.error("Invite code must be at least 4 characters")
    return
  }

  isCreatingCode.value = true
  try {
    const result = await createInviteCode(
      newCode.value.code,
      newCode.value.description,
      newCode.value.max_uses
    )
    toast.success("Invite code created successfully")
    createdCodeResult.value = result.code
    newCode.value = { code: "", description: "", max_uses: 0 }
    loadInviteCodes()
  } catch (error) {
    toast.error("Failed to create invite code", { description: errMsg(error) })
  } finally {
    isCreatingCode.value = false
  }
}

function resetCreateDialog(open: boolean) {
  createCodeDialogOpen.value = open
  if (!open) {
    createdCodeResult.value = null
    newCode.value = { code: "", description: "", max_uses: 0 }
  }
}

function openEditCodeDialog(code: InviteCode) {
  codeToEdit.value = code
  editCode.value = {
    description: code.description || "",
    max_uses: code.max_uses,
    is_active: code.is_active,
  }
  editCodeDialogOpen.value = true
}

async function handleUpdateCode() {
  if (!codeToEdit.value) return
  isUpdatingCode.value = true
  try {
    await updateInviteCode(codeToEdit.value.id, {
      description: editCode.value.description || undefined,
      max_uses: editCode.value.max_uses,
      is_active: editCode.value.is_active,
    })
    toast.success("Invite code updated successfully")
    editCodeDialogOpen.value = false
    codeToEdit.value = null
    loadInviteCodes()
  } catch (error) {
    toast.error("Failed to update invite code", { description: errMsg(error) })
  } finally {
    isUpdatingCode.value = false
  }
}

function openDeleteCodeDialog(code: InviteCode) {
  codeToDelete.value = code
  deleteCodeDialogOpen.value = true
}

async function confirmDeleteCode() {
  if (!codeToDelete.value) return
  isDeletingCode.value = true
  try {
    await deleteInviteCode(codeToDelete.value.id)
    toast.success("Invite code deleted successfully")
    deleteCodeDialogOpen.value = false
    codeToDelete.value = null
    loadInviteCodes()
  } catch (error) {
    toast.error("Failed to delete invite code", { description: errMsg(error) })
  } finally {
    isDeletingCode.value = false
  }
}

function copyCreatedCode() {
  if (!createdCodeResult.value) return
  navigator.clipboard.writeText(createdCodeResult.value)
  toast.success("Copied to clipboard")
}
</script>

<template>
  <div v-if="isLoading" class="flex h-full items-center justify-center">
    <Spinner class="size-8" />
  </div>

  <div v-else class="flex flex-col gap-6 p-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold">Admin Dashboard</h1>
        <p class="text-muted-foreground">Overview of your application statistics</p>
      </div>
      <Button variant="outline" @click="refreshAll">
        <Icon icon="lucide:refresh-cw" class="mr-2 size-4" />
        Refresh
      </Button>
    </div>

    <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <StatCard
        title="Total Users"
        :value="stats?.total_users ?? 0"
        icon="lucide:users"
        :trend="{ value: stats?.users_this_week ?? 0, label: 'this week' }"
      />
      <StatCard
        title="Flashcard Sets"
        :value="stats?.total_flashcard_sets ?? 0"
        icon="lucide:layers"
        description="Total sets created"
      />
      <StatCard
        title="Total Cards"
        :value="stats?.total_cards ?? 0"
        icon="lucide:credit-card"
        description="Individual flashcards"
      />
      <StatCard
        title="New Today"
        :value="stats?.users_today ?? 0"
        icon="lucide:user-plus"
        description="Users registered today"
      />
    </div>

    <div class="grid gap-4 md:grid-cols-3">
      <div class="rounded-xl border bg-card p-4">
        <div class="flex items-center gap-3">
          <div class="rounded-full bg-success/10 p-2">
            <Icon icon="lucide:calendar" class="size-5 text-success" />
          </div>
          <div>
            <p class="text-sm text-muted-foreground">Today</p>
            <p class="text-xl font-semibold">{{ stats?.users_today ?? 0 }} users</p>
          </div>
        </div>
      </div>
      <div class="rounded-xl border bg-card p-4">
        <div class="flex items-center gap-3">
          <div class="rounded-full bg-primary/10 p-2">
            <Icon icon="lucide:calendar-days" class="size-5 text-primary" />
          </div>
          <div>
            <p class="text-sm text-muted-foreground">This Week</p>
            <p class="text-xl font-semibold">{{ stats?.users_this_week ?? 0 }} users</p>
          </div>
        </div>
      </div>
      <div class="rounded-xl border bg-card p-4">
        <div class="flex items-center gap-3">
          <div class="rounded-full bg-primary/10 p-2">
            <Icon icon="lucide:calendar-range" class="size-5 text-primary" />
          </div>
          <div>
            <p class="text-sm text-muted-foreground">This Month</p>
            <p class="text-xl font-semibold">{{ stats?.users_this_month ?? 0 }} users</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Users -->
    <div class="rounded-xl border bg-card">
      <div class="border-b p-4">
        <h2 class="text-lg font-semibold">Recent Users</h2>
        <p class="text-sm text-muted-foreground">{{ usersTotal }} total users</p>
      </div>

      <div v-if="isLoadingUsers" class="flex items-center justify-center p-8">
        <Spinner class="size-6" />
      </div>

      <div
        v-else-if="users.length === 0"
        class="flex flex-col items-center justify-center gap-2 p-8 text-muted-foreground"
      >
        <Icon icon="lucide:users" class="size-12 opacity-50" />
        <p>No users found</p>
      </div>

      <template v-else>
        <div class="overflow-x-auto">
          <table class="w-full">
            <thead class="border-b bg-muted/50">
              <tr>
                <th class="px-4 py-3 text-left text-sm font-medium">User</th>
                <th class="px-4 py-3 text-left text-sm font-medium">Email</th>
                <th class="px-4 py-3 text-center text-sm font-medium">Role</th>
                <th class="px-4 py-3 text-center text-sm font-medium">Sets</th>
                <th class="px-4 py-3 text-center text-sm font-medium">Cards</th>
                <th class="px-4 py-3 text-left text-sm font-medium">Joined</th>
                <th class="px-4 py-3 text-center text-sm font-medium">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr v-for="user in users" :key="user.id" class="hover:bg-muted/50">
                <td class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <div
                      class="flex size-8 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary"
                    >
                      {{ user.display_name?.[0]?.toUpperCase() || user.email[0].toUpperCase() }}
                    </div>
                    <span class="preserve-case font-medium">
                      {{ user.display_name || "No name" }}
                    </span>
                    <span
                      v-if="currentUser?.id === user.id"
                      class="rounded-full bg-primary/20 px-1.5 py-0.5 text-[10px] font-medium text-primary"
                    >
                      You
                    </span>
                  </div>
                </td>
                <td class="preserve-case px-4 py-3 text-sm text-muted-foreground">
                  {{ user.email }}
                </td>
                <td class="px-4 py-3 text-center">
                  <span
                    v-if="user.is_super_admin"
                    class="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-1 text-xs font-medium text-warning"
                  >
                    <Icon icon="lucide:crown" class="size-3" />
                    Super
                  </span>
                  <Button
                    v-else
                    variant="ghost"
                    size="sm"
                    :disabled="
                      currentUser?.id === user.id ||
                      !canModify(user) ||
                      togglingAdminUserId === user.id
                    "
                    :class="
                      user.is_admin
                        ? 'text-primary hover:text-primary hover:bg-primary/10'
                        : 'text-muted-foreground hover:text-foreground'
                    "
                    :title="toggleTitle(user)"
                    @click="openAdminToggleDialog(user.id, user.email, user.is_admin)"
                  >
                    <Spinner v-if="togglingAdminUserId === user.id" class="size-4" />
                    <Icon
                      v-else
                      :icon="user.is_admin ? 'lucide:shield-check' : 'lucide:shield'"
                      class="size-4"
                    />
                  </Button>
                </td>
                <td class="px-4 py-3 text-center">
                  <span
                    class="inline-flex items-center rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary"
                  >
                    {{ user.flashcard_sets }}
                  </span>
                </td>
                <td class="px-4 py-3 text-center">
                  <span
                    class="inline-flex items-center rounded-full bg-success/10 px-2 py-1 text-xs font-medium text-success"
                  >
                    {{ user.total_cards }}
                  </span>
                </td>
                <td class="px-4 py-3 text-sm text-muted-foreground">
                  {{ formatDate(user.created_at) }}
                </td>
                <td class="px-4 py-3 text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    :disabled="currentUser?.id === user.id"
                    class="text-destructive hover:text-destructive hover:bg-destructive/10"
                    :title="currentUser?.id === user.id ? 'Cannot delete yourself' : 'Delete user'"
                    @click="openDeleteDialog(user.id, user.email)"
                  >
                    <Icon icon="lucide:trash-2" class="size-4" />
                  </Button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="totalPages > 1" class="flex items-center justify-between border-t p-4">
          <p class="text-sm text-muted-foreground">
            Showing {{ usersPage * USERS_PER_PAGE + 1 }} to
            {{ Math.min((usersPage + 1) * USERS_PER_PAGE, usersTotal) }} of {{ usersTotal }}
          </p>
          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              :disabled="usersPage === 0"
              @click="handlePageChange(usersPage - 1)"
            >
              <Icon icon="lucide:chevron-left" class="size-4" />
            </Button>
            <span class="text-sm">Page {{ usersPage + 1 }} of {{ totalPages }}</span>
            <Button
              variant="outline"
              size="sm"
              :disabled="usersPage >= totalPages - 1"
              @click="handlePageChange(usersPage + 1)"
            >
              <Icon icon="lucide:chevron-right" class="size-4" />
            </Button>
          </div>
        </div>
      </template>
    </div>

    <!-- Invite codes -->
    <div class="rounded-xl border bg-card">
      <div class="flex items-center justify-between border-b p-4">
        <div>
          <h2 class="text-lg font-semibold">Invite Codes</h2>
          <p class="text-sm text-muted-foreground">Manage registration invite codes</p>
        </div>
        <Button @click="createCodeDialogOpen = true">
          <Icon icon="lucide:plus" class="mr-2 size-4" />
          New Code
        </Button>
      </div>

      <div v-if="isLoadingInviteCodes" class="flex items-center justify-center p-8">
        <Spinner class="size-6" />
      </div>

      <div
        v-else-if="inviteCodes.length === 0"
        class="flex flex-col items-center justify-center gap-2 p-8 text-muted-foreground"
      >
        <Icon icon="lucide:ticket" class="size-12 opacity-50" />
        <p>No invite codes found</p>
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full">
          <thead class="border-b bg-muted/50">
            <tr>
              <th class="px-4 py-3 text-left text-sm font-medium">Code</th>
              <th class="px-4 py-3 text-left text-sm font-medium">Description</th>
              <th class="px-4 py-3 text-center text-sm font-medium">Usage</th>
              <th class="px-4 py-3 text-center text-sm font-medium">Status</th>
              <th class="px-4 py-3 text-left text-sm font-medium">Created</th>
              <th class="px-4 py-3 text-center text-sm font-medium">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-for="code in inviteCodes" :key="code.id" class="hover:bg-muted/50">
              <td class="px-4 py-3">
                <div class="flex items-center gap-3">
                  <div class="rounded-full bg-primary/10 p-2">
                    <Icon icon="lucide:ticket" class="size-4 text-primary" />
                  </div>
                  <code class="preserve-case rounded bg-muted px-2 py-1 font-mono text-sm">
                    {{ code.code_hint || "???***" }}
                  </code>
                </div>
              </td>
              <td class="preserve-case px-4 py-3 text-sm text-muted-foreground">
                {{ code.description || "-" }}
              </td>
              <td class="px-4 py-3 text-center">
                <span
                  class="inline-flex items-center rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary"
                >
                  {{ code.current_uses }} / {{ code.max_uses === 0 ? "∞" : code.max_uses }}
                </span>
              </td>
              <td class="px-4 py-3 text-center">
                <span
                  class="inline-flex items-center rounded-full px-2 py-1 text-xs font-medium"
                  :class="
                    code.is_active ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'
                  "
                >
                  {{ code.is_active ? "Active" : "Inactive" }}
                </span>
              </td>
              <td class="px-4 py-3 text-sm text-muted-foreground">
                {{ formatDate(code.created_at) }}
              </td>
              <td class="px-4 py-3 text-center">
                <div class="flex items-center justify-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Edit invite code"
                    @click="openEditCodeDialog(code)"
                  >
                    <Icon icon="lucide:pencil" class="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    class="text-destructive hover:text-destructive hover:bg-destructive/10"
                    title="Delete invite code"
                    @click="openDeleteCodeDialog(code)"
                  >
                    <Icon icon="lucide:trash-2" class="size-4" />
                  </Button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Admin toggle. The React copy of this dialog was in Chinese; CLAUDE.md
         requires English UI throughout. -->
    <AlertDialog v-model:open="adminDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {{ userToToggleAdmin?.isAdmin ? "Remove admin privileges?" : "Grant admin privileges?" }}
          </AlertDialogTitle>
          <AlertDialogDescription class="space-y-2">
            <span class="block">
              You are about to
              {{ userToToggleAdmin?.isAdmin ? "remove" : "grant" }} admin privileges for
              <span class="preserve-case font-medium text-foreground">
                {{ userToToggleAdmin?.email }}
              </span>
              .
            </span>
            <span v-if="!userToToggleAdmin?.isAdmin" class="block text-warning">
              Admins can manage users, invite codes and system settings. Only grant this to
              someone you trust.
            </span>
            <span v-else class="block text-muted-foreground">
              This user will lose access to all admin features.
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            :class="
              userToToggleAdmin?.isAdmin
                ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                : 'bg-primary text-primary-foreground hover:bg-primary/90'
            "
            @click="confirmToggleAdmin"
          >
            <Icon
              :icon="userToToggleAdmin?.isAdmin ? 'lucide:shield-off' : 'lucide:shield-check'"
              class="mr-2 size-4"
            />
            {{ userToToggleAdmin?.isAdmin ? "Remove access" : "Grant access" }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <!-- Delete user -->
    <AlertDialog v-model:open="deleteDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you sure you want to delete this user?</AlertDialogTitle>
          <AlertDialogDescription class="space-y-2">
            <span class="block">
              You are about to delete the user
              <span class="preserve-case font-medium text-foreground">
                {{ userToDelete?.email }}
              </span>
            </span>
            <span class="block text-destructive">
              This action will permanently delete all data associated with this user, including
              all flashcard sets and flashcards. This action cannot be undone.
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="isDeleting">Cancel</AlertDialogCancel>
          <AlertDialogAction
            :disabled="isDeleting"
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="confirmDeleteUser"
          >
            <template v-if="isDeleting">
              <Spinner class="mr-2 size-4" />
              Deleting...
            </template>
            <template v-else>
              <Icon icon="lucide:trash-2" class="mr-2 size-4" />
              Confirm Delete
            </template>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <!-- Create invite code -->
    <Dialog :open="createCodeDialogOpen" @update:open="resetCreateDialog">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create New Invite Code</DialogTitle>
          <DialogDescription>
            Create a new invite code for user registration. The invite code will be securely
            hashed and stored.
          </DialogDescription>
        </DialogHeader>

        <div v-if="createdCodeResult" class="space-y-4">
          <div class="rounded-lg border border-success/20 bg-success/10 p-4">
            <div class="flex items-center gap-2 text-success">
              <Icon icon="lucide:check-circle" class="size-5" />
              <span class="font-medium">Invite Code Created Successfully!</span>
            </div>
            <p class="mt-2 text-sm text-muted-foreground">
              Please copy this invite code immediately. It will not be shown again after closing.
            </p>
          </div>
          <div class="flex items-center gap-2 rounded-lg border bg-muted p-3">
            <code class="preserve-case flex-1 font-mono text-lg">{{ createdCodeResult }}</code>
            <Button size="sm" variant="outline" @click="copyCreatedCode">
              <Icon icon="lucide:copy" class="size-4" />
            </Button>
          </div>
        </div>

        <div v-else class="space-y-4">
          <div class="space-y-2">
            <Label for="newCode">Invite Code *</Label>
            <Input
              id="newCode"
              v-model="newCode.code"
              placeholder="e.g., WELCOME2025"
              :disabled="isCreatingCode"
            />
            <p class="text-xs text-muted-foreground">
              At least 4 characters. It is recommended to use a combination of uppercase letters
              and numbers.
            </p>
          </div>
          <div class="space-y-2">
            <Label for="newCodeDescription">Description</Label>
            <Input
              id="newCodeDescription"
              v-model="newCode.description"
              placeholder="e.g., For early users only"
              :disabled="isCreatingCode"
            />
          </div>
          <div class="space-y-2">
            <Label for="newCodeMaxUses">Maximum Uses</Label>
            <Input
              id="newCodeMaxUses"
              :model-value="newCode.max_uses"
              type="number"
              min="0"
              :disabled="isCreatingCode"
              @update:model-value="newCode.max_uses = Number($event) || 0"
            />
            <p class="text-xs text-muted-foreground">Set to 0 for unlimited uses.</p>
          </div>
        </div>

        <DialogFooter>
          <Button v-if="createdCodeResult" @click="resetCreateDialog(false)">Completed</Button>
          <template v-else>
            <Button variant="outline" :disabled="isCreatingCode" @click="resetCreateDialog(false)">
              Cancel
            </Button>
            <Button :disabled="isCreatingCode" @click="handleCreateCode">
              <template v-if="isCreatingCode">
                <Spinner class="mr-2 size-4" />
                Creating...
              </template>
              <template v-else>Create Invite Code</template>
            </Button>
          </template>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Edit invite code -->
    <Dialog v-model:open="editCodeDialogOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Invite Code</DialogTitle>
          <DialogDescription>
            Modify the settings of the invite code. Note: The invite code itself cannot be changed.
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-4">
          <div class="space-y-2">
            <Label for="editCodeDescription">Description</Label>
            <Input
              id="editCodeDescription"
              v-model="editCode.description"
              placeholder="e.g., For early users only"
              :disabled="isUpdatingCode"
            />
          </div>
          <div class="space-y-2">
            <Label for="editCodeMaxUses">Maximum Uses</Label>
            <Input
              id="editCodeMaxUses"
              :model-value="editCode.max_uses"
              type="number"
              min="0"
              :disabled="isUpdatingCode"
              @update:model-value="editCode.max_uses = Number($event) || 0"
            />
            <p class="text-xs text-muted-foreground">
              Set to 0 for unlimited uses. Currently used: {{ codeToEdit?.current_uses ?? 0 }} times
            </p>
          </div>
          <div class="flex items-center gap-3">
            <Label for="editCodeActive">Status</Label>
            <Button
              id="editCodeActive"
              :variant="editCode.is_active ? 'default' : 'outline'"
              size="sm"
              :disabled="isUpdatingCode"
              @click="editCode.is_active = !editCode.is_active"
            >
              <Icon :icon="editCode.is_active ? 'lucide:check' : 'lucide:x'" class="mr-1 size-4" />
              {{ editCode.is_active ? "Active" : "Inactive" }}
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" :disabled="isUpdatingCode" @click="editCodeDialogOpen = false">
            Cancel
          </Button>
          <Button :disabled="isUpdatingCode" @click="handleUpdateCode">
            <template v-if="isUpdatingCode">
              <Spinner class="mr-2 size-4" />
              Updating...
            </template>
            <template v-else>Save Changes</template>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Delete invite code -->
    <AlertDialog v-model:open="deleteCodeDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you sure you want to delete this invite code?</AlertDialogTitle>
          <AlertDialogDescription class="space-y-2">
            <span class="block">
              You are about to delete the invite code
              <span class="preserve-case font-medium text-foreground">
                {{ codeToDelete?.description || "No Description" }}
              </span>
            </span>
            <span class="block text-muted-foreground">
              This invite code has been used {{ codeToDelete?.current_uses ?? 0 }} times. Once
              deleted, new users will no longer be able to register using this invite code.
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="isDeletingCode">Cancel</AlertDialogCancel>
          <AlertDialogAction
            :disabled="isDeletingCode"
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="confirmDeleteCode"
          >
            <template v-if="isDeletingCode">
              <Spinner class="mr-2 size-4" />
              Deleting...
            </template>
            <template v-else>
              <Icon icon="lucide:trash-2" class="mr-2 size-4" />
              Confirm Delete
            </template>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
