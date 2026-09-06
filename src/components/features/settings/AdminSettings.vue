<script setup lang="ts">
import { onMounted, ref } from "vue"
import { toast } from "vue-sonner"
import { Icon } from "@iconify/vue"
import Button from "@/components/ui/Button.vue"
import Input from "@/components/ui/Input.vue"
import Label from "@/components/ui/Label.vue"
import Spinner from "@/components/ui/Spinner.vue"
import Select from "@/components/ui/Select.vue"
import SelectContent from "@/components/ui/SelectContent.vue"
import SelectItem from "@/components/ui/SelectItem.vue"
import SelectTrigger from "@/components/ui/SelectTrigger.vue"
import SelectValue from "@/components/ui/SelectValue.vue"
import Tabs from "@/components/ui/Tabs.vue"
import TabsContent from "@/components/ui/TabsContent.vue"
import TabsList from "@/components/ui/TabsList.vue"
import TabsTrigger from "@/components/ui/TabsTrigger.vue"
import GeminiTabPanel from "./GeminiTabPanel.vue"
import { PROVIDER_INFO } from "./gemini-models"
import { isAuthenticated, getStoredUser } from "@/lib/api/auth"
import {
  getAdminLLMConfig,
  setActiveProvider,
  updateLLMProvider,
  updateGeminiSettings,
} from "@/lib/api/settings"

const isLoading = ref(true)
const isSaving = ref<string | null>(null)

const activeProvider = ref("")
const providerSettings = ref<Record<string, { api_key: string; model: string; base_url?: string }>>(
  {}
)

const geminiKey = ref("")
const geminiFlashcardModel = ref("gemini-2.0-flash")
const geminiExamModel = ref("gemini-2.0-flash")

async function loadConfig() {
  try {
    const data = await getAdminLLMConfig()
    activeProvider.value = data.active_provider
    geminiKey.value = data.gemini_api_key || ""
    geminiFlashcardModel.value = data.gemini_flashcard_model || "gemini-2.0-flash"
    geminiExamModel.value =
      data.gemini_exam_model || data.gemini_flashcard_model || "gemini-2.0-flash"

    const settings: typeof providerSettings.value = {}
    for (const p of data.providers) {
      settings[p.id] = { api_key: p.api_key, model: p.model, base_url: p.base_url }
    }
    providerSettings.value = settings
  } catch (error) {
    toast.error("Failed to load settings", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  const user = getStoredUser()
  if (!isAuthenticated() || !user?.is_admin) {
    toast.error("Admin access required")
    window.location.href = "/"
    return
  }
  loadConfig()
})

async function handleSetActiveProvider(value: unknown) {
  const provider = value as string
  isSaving.value = "provider"
  try {
    await setActiveProvider(provider)
    activeProvider.value = provider
    toast.success("Active provider updated", { description: PROVIDER_INFO[provider]?.name })
  } catch (error) {
    toast.error("Failed to update provider", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  } finally {
    isSaving.value = null
  }
}

async function handleSaveProvider(providerId: string) {
  const settings = providerSettings.value[providerId]
  if (!settings) return

  isSaving.value = providerId
  try {
    await updateLLMProvider(providerId, {
      api_key: settings.api_key,
      model: settings.model,
      base_url: settings.base_url,
    })
    toast.success("Provider settings saved", { description: PROVIDER_INFO[providerId]?.name })
  } catch (error) {
    toast.error("Failed to save settings", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  } finally {
    isSaving.value = null
  }
}

/**
 * The React version had handleSaveFlashcard and handleSaveExam as separate
 * functions with identical bodies — both persisted all three Gemini values.
 * One function, parameterised only by which toast to show.
 */
async function saveGemini(which: "flashcard" | "exam") {
  isSaving.value = which
  try {
    await updateGeminiSettings(geminiKey.value, geminiFlashcardModel.value, geminiExamModel.value)
    toast.success(which === "flashcard" ? "Flashcard settings saved" : "Exam paper settings saved")
  } catch (error) {
    toast.error("Failed to save settings", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  } finally {
    isSaving.value = null
  }
}

function updateProviderSetting(providerId: string, field: "api_key" | "model", value: string) {
  const current = providerSettings.value[providerId] ?? { api_key: "", model: "" }
  providerSettings.value = {
    ...providerSettings.value,
    [providerId]: { ...current, [field]: value },
  }
}

const flashcardTips = [
  "<strong>Gemini 2.0 Flash</strong> - Best balance of speed and quality",
  "<strong>Gemini 1.5 Pro</strong> - Best for complex PDFs",
  "<strong>Gemini 2.0 Flash Lite</strong> - Fastest, for simple content",
]

const examTips = [
  "<strong>Gemini 2.0 Flash</strong> - Best balance of speed and quality for exam generation",
  "<strong>Gemini 1.5 Pro</strong> - Best for complex lecture notes with many topics",
  "<strong>Gemini 2.0 Flash Lite</strong> - Fastest, for quick exam drafts",
]
</script>

<template>
  <div v-if="isLoading" class="flex h-full items-center justify-center">
    <Spinner class="size-8" />
  </div>

  <div v-else class="flex flex-col gap-6 max-w-4xl mx-auto">
    <div>
      <h1 class="text-2xl font-bold flex items-center gap-2">
        <Icon icon="lucide:settings" class="size-6" />
        System Settings
      </h1>
      <p class="text-muted-foreground">Configure AI models for different features</p>
    </div>

    <Tabs default-value="llm" class="w-full">
      <TabsList class="grid w-full grid-cols-3">
        <TabsTrigger value="llm" class="flex items-center gap-2">
          <Icon icon="lucide:brain" class="size-4" />
          <span class="hidden sm:inline">LLM Providers</span>
          <span class="sm:hidden">LLM</span>
        </TabsTrigger>
        <TabsTrigger value="flashcard" class="flex items-center gap-2">
          <Icon icon="lucide:layers" class="size-4" />
          <span class="hidden sm:inline">Flashcard</span>
          <span class="sm:hidden">Flash</span>
        </TabsTrigger>
        <TabsTrigger value="exam" class="flex items-center gap-2">
          <Icon icon="lucide:clipboard-list" class="size-4" />
          <span class="hidden sm:inline">Exam Paper</span>
          <span class="sm:hidden">Exam</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent value="llm" class="space-y-6 mt-6">
        <div class="rounded-lg bg-primary/10 border border-primary/20 p-4">
          <p class="text-sm text-primary">
            <Icon icon="lucide:info" class="inline mr-2 size-4" />
            These providers are used for <strong>Document Tools</strong>,
            <strong>Translate</strong>, <strong>Word Finder</strong>, and other text processing
            features.
          </p>
        </div>

        <div class="rounded-xl border bg-card p-6 space-y-4">
          <div>
            <h2 class="text-lg font-semibold">Active LLM Provider</h2>
            <p class="text-sm text-muted-foreground">
              Select which provider to use for text processing
            </p>
          </div>
          <Select
            :model-value="activeProvider"
            :disabled="isSaving === 'provider'"
            @update:model-value="handleSetActiveProvider"
          >
            <SelectTrigger class="w-full max-w-xs">
              <SelectValue placeholder="Select provider" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="(info, id) in PROVIDER_INFO" :key="id" :value="id">
                <div class="flex items-center gap-2">
                  <span>{{ info.name }}</span>
                  <Icon
                    v-if="providerSettings[id]?.api_key"
                    icon="lucide:check-circle"
                    class="size-4 text-success"
                  />
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div
          v-for="(info, providerId) in PROVIDER_INFO"
          :key="providerId"
          class="rounded-xl border bg-card p-6 space-y-4"
          :class="providerId === activeProvider ? 'ring-2 ring-primary' : ''"
        >
          <div class="flex items-start justify-between">
            <div class="space-y-1">
              <h3 class="text-lg font-semibold flex items-center gap-2">
                {{ info.name }}
                <span
                  v-if="providerId === activeProvider"
                  class="text-xs px-2 py-0.5 rounded-full bg-primary/20 text-primary"
                >
                  Active
                </span>
                <Icon
                  v-if="providerSettings[providerId]?.api_key"
                  icon="lucide:key"
                  class="size-4 text-success"
                />
              </h3>
              <p class="text-sm text-muted-foreground">{{ info.description }}</p>
            </div>
            <a
              :href="info.url"
              target="_blank"
              rel="noopener noreferrer"
              class="text-xs text-primary hover:underline flex items-center gap-1"
            >
              Get API Key
              <Icon icon="lucide:external-link" class="size-3" />
            </a>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-2">
              <Label :for="`${providerId}-key`">API Key</Label>
              <Input
                :id="`${providerId}-key`"
                type="password"
                :model-value="providerSettings[providerId]?.api_key ?? ''"
                placeholder="Enter API key..."
                @update:model-value="updateProviderSetting(providerId, 'api_key', String($event))"
              />
            </div>
            <div class="space-y-2">
              <Label :for="`${providerId}-model`">Model</Label>
              <Select
                :model-value="providerSettings[providerId]?.model || info.models[0]?.value"
                @update:model-value="updateProviderSetting(providerId, 'model', String($event))"
              >
                <SelectTrigger :id="`${providerId}-model`">
                  <SelectValue placeholder="Select model" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="m in info.models" :key="m.value" :value="m.value">
                    {{ m.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button
            class="w-full sm:w-auto"
            :disabled="isSaving === providerId"
            @click="handleSaveProvider(providerId)"
          >
            <template v-if="isSaving === providerId">
              <Spinner class="mr-2 size-4" />
              Saving...
            </template>
            <template v-else>
              <Icon icon="lucide:save" class="mr-2 size-4" />
              Save {{ info.name }}
            </template>
          </Button>
        </div>
      </TabsContent>

      <TabsContent value="flashcard" class="space-y-6 mt-6">
        <GeminiTabPanel
          v-model:api-key="geminiKey"
          v-model:model="geminiFlashcardModel"
          icon="lucide:layers"
          title="Flashcard Generator Settings"
          blurb="Flashcard Generator uses <strong>Google Gemini</strong> for PDF processing and flashcard generation."
          description="Configure Gemini model for PDF flashcard generation"
          key-id="flashcard-gemini-key"
          model-id="flashcard-model"
          model-label="Flashcard Model"
          :tips="flashcardTips"
          save-label="Save Flashcard Settings"
          :is-saving="isSaving === 'flashcard'"
          @save="saveGemini('flashcard')"
        />
      </TabsContent>

      <TabsContent value="exam" class="space-y-6 mt-6">
        <GeminiTabPanel
          v-model:api-key="geminiKey"
          v-model:model="geminiExamModel"
          icon="lucide:clipboard-list"
          title="Exam Paper Generator Settings"
          blurb="Exam Paper Generator uses <strong>Google Gemini</strong> for PDF processing and exam question generation."
          description="Configure Gemini model for exam paper generation"
          key-id="exam-gemini-key"
          model-id="exam-model"
          model-label="Exam Paper Model"
          :tips="examTips"
          save-label="Save Exam Paper Settings"
          :is-saving="isSaving === 'exam'"
          notice-tone="warning"
          shared-key-note
          @save="saveGemini('exam')"
        />
      </TabsContent>
    </Tabs>

    <div class="rounded-lg bg-muted p-4">
      <p class="text-sm text-muted-foreground">
        <Icon icon="lucide:shield" class="inline mr-2 size-4" />
        <strong>Security:</strong> API keys are stored securely on the server and shared across
        all users.
      </p>
    </div>
  </div>
</template>
