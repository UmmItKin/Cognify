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

/**
 * Merges LoginPage.tsx and login-form.tsx, which were split only so the form
 * could be reused — it never was. The React version also logged every submit
 * (including a masked password field) to the console; those calls are dropped.
 */

const { login } = useAuth()

const email = ref("")
const password = ref("")
const isLoading = ref(false)

async function onSubmit() {
  if (!email.value || !password.value) {
    toast.error("Please enter email and password")
    return
  }

  isLoading.value = true
  try {
    await login(email.value, password.value)
    toast.success("Login successful!")
    window.location.href = "/"
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Login failed")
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
              <h1 class="text-xl font-bold">Welcome to Cognify!</h1>
              <FieldDescription>
                Don't have an account?
                <a href="/signup">Sign up</a>
              </FieldDescription>
            </div>

            <Field>
              <FieldLabel for="email">Email</FieldLabel>
              <Input
                id="email"
                v-model="email"
                name="email"
                type="email"
                placeholder="m@example.com"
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
                placeholder="Enter your password"
                :disabled="isLoading"
                required
                autocomplete="current-password"
              />
            </Field>

            <Field>
              <Button type="submit" :disabled="isLoading" class="w-full">
                <Loader2 v-if="isLoading" class="mr-2 h-4 w-4 animate-spin" />
                Login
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
