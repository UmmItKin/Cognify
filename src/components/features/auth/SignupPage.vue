<script setup lang="ts">
import { ref } from "vue"
import { GalleryVerticalEnd, Loader2 } from "lucide-vue-next"
import { toast } from "vue-sonner"
import Button from "@/components/ui/Button.vue"
import Input from "@/components/ui/Input.vue"
import Field from "@/components/ui/Field.vue"
import FieldGroup from "@/components/ui/FieldGroup.vue"
import FieldLabel from "@/components/ui/FieldLabel.vue"
import FieldDescription from "@/components/ui/FieldDescription.vue"
import FieldSeparator from "@/components/ui/FieldSeparator.vue"
import SocialButtons from "./SocialButtons.vue"
import { useAuth } from "@/composables/use-auth"

// Merges SignupPage.tsx and signup-form.tsx; see LoginPage.vue for why.

const { register } = useAuth()

const name = ref("")
const email = ref("")
const password = ref("")
const confirmPassword = ref("")
const inviteCode = ref("")
const isLoading = ref(false)

async function onSubmit() {
  if (!name.value || !email.value || !password.value || !inviteCode.value) {
    toast.error("Please fill in all fields")
    return
  }
  if (password.value !== confirmPassword.value) {
    toast.error("Passwords do not match")
    return
  }
  if (password.value.length < 8) {
    toast.error("Password must be at least 8 characters")
    return
  }
  if (inviteCode.value.length < 4) {
    toast.error("Invalid invite code")
    return
  }

  isLoading.value = true
  try {
    await register(email.value, password.value, inviteCode.value, name.value)
    toast.success("Account created successfully!")
    window.location.href = "/"
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Registration failed")
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="bg-background flex min-h-[80vh] flex-col items-center justify-center gap-6 p-6 md:p-10">
    <div class="w-full max-w-sm">
      <div class="flex flex-col gap-6">
        <form autocomplete="on" method="post" @submit.prevent="onSubmit">
          <FieldGroup>
            <div class="flex flex-col items-center gap-2 text-center">
              <div class="flex size-8 items-center justify-center rounded-md">
                <GalleryVerticalEnd class="size-6" />
              </div>
              <h1 class="text-xl font-bold">Create an account</h1>
              <FieldDescription>
                Already have an account?
                <a href="/login">Sign in</a>
              </FieldDescription>
            </div>

            <Field>
              <FieldLabel for="fullname">Full Name</FieldLabel>
              <Input
                id="fullname"
                v-model="name"
                name="fullname"
                type="text"
                placeholder="Leon Kennedy"
                :disabled="isLoading"
                required
                autocomplete="name"
              />
            </Field>

            <Field>
              <FieldLabel for="email">Email</FieldLabel>
              <Input
                id="email"
                v-model="email"
                name="email"
                type="email"
                placeholder="leon.kennedy@example.com"
                :disabled="isLoading"
                required
                autocomplete="email username"
              />
            </Field>

            <Field>
              <FieldLabel for="password">Password</FieldLabel>
              <Input
                id="password"
                v-model="password"
                name="password"
                type="password"
                placeholder="At least 8 characters"
                :disabled="isLoading"
                required
                autocomplete="new-password"
              />
            </Field>

            <Field>
              <FieldLabel for="confirm-password">Confirm Password</FieldLabel>
              <Input
                id="confirm-password"
                v-model="confirmPassword"
                name="confirm-password"
                type="password"
                placeholder="Confirm your password"
                :disabled="isLoading"
                required
                autocomplete="new-password"
              />
            </Field>

            <Field>
              <FieldLabel for="invite-code">Invite Code</FieldLabel>
              <Input
                id="invite-code"
                v-model="inviteCode"
                type="text"
                placeholder="Enter your invite code"
                :disabled="isLoading"
                required
                autocomplete="off"
              />
              <FieldDescription>
                An invite code is required to create an account.
              </FieldDescription>
            </Field>

            <Field>
              <Button type="submit" :disabled="isLoading" class="w-full">
                <Loader2 v-if="isLoading" class="mr-2 h-4 w-4 animate-spin" />
                Create Account
              </Button>
            </Field>

            <FieldSeparator>Or</FieldSeparator>
            <SocialButtons />
          </FieldGroup>
        </form>

        <FieldDescription class="px-6 text-center">
          By clicking continue, you agree to our <a href="#">Terms of Service</a>
          and <a href="#">Privacy Policy</a>.
        </FieldDescription>
      </div>
    </div>
  </div>
</template>
