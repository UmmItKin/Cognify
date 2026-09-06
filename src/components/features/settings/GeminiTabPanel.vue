<script setup lang="ts">
import type { Component } from "vue"
import { CheckCircle, ExternalLink, Info, Save } from "lucide-vue-next"
import Button from "@/components/ui/Button.vue"
import Input from "@/components/ui/Input.vue"
import Label from "@/components/ui/Label.vue"
import Select from "@/components/ui/Select.vue"
import SelectContent from "@/components/ui/SelectContent.vue"
import SelectItem from "@/components/ui/SelectItem.vue"
import SelectTrigger from "@/components/ui/SelectTrigger.vue"
import SelectValue from "@/components/ui/SelectValue.vue"
import Spinner from "@/components/ui/Spinner.vue"
import { GEMINI_MODELS } from "./gemini-models"

/**
 * The Flashcard and Exam Paper tabs were ~80 lines of near-identical markup in
 * the React version, differing only in labels, icon and model tips. One
 * component with props instead.
 */

defineProps<{
  icon: Component
  title: string
  blurb: string
  description: string
  keyId: string
  modelId: string
  modelLabel: string
  tips: string[]
  saveLabel: string
  isSaving: boolean
  noticeTone?: "primary" | "warning"
  sharedKeyNote?: boolean
}>()

const apiKey = defineModel<string>("apiKey", { required: true })
const model = defineModel<string>("model", { required: true })

const emit = defineEmits<{ save: [] }>()
</script>

<template>
  <div
    class="rounded-lg border p-4"
    :class="
      noticeTone === 'warning'
        ? 'bg-warning/10 border-warning/20'
        : 'bg-primary/10 border-primary/20'
    "
  >
    <p class="text-sm" :class="noticeTone === 'warning' ? 'text-warning' : 'text-primary'">
      <Info class="inline mr-2 size-4" />
      <span v-html="blurb" />
    </p>
  </div>

  <div class="rounded-xl border bg-card p-6 space-y-6">
    <div class="flex items-start justify-between">
      <div class="space-y-1">
        <h2 class="text-lg font-semibold flex items-center gap-2">
          <component :is="icon" class="size-5" />
          {{ title }}
          <CheckCircle v-if="apiKey" class="size-4 text-success" />
        </h2>
        <p class="text-sm text-muted-foreground">{{ description }}</p>
      </div>
      <a
        href="https://aistudio.google.com/apikey"
        target="_blank"
        rel="noopener noreferrer"
        class="text-xs text-primary hover:underline flex items-center gap-1"
      >
        Get Gemini API Key
        <ExternalLink class="size-3" />
      </a>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div class="space-y-2">
        <Label :for="keyId">Gemini API Key</Label>
        <Input :id="keyId" v-model="apiKey" type="password" placeholder="Enter Gemini API key..." />
        <p v-if="sharedKeyNote" class="text-xs text-muted-foreground">
          Same API key is shared with Flashcard
        </p>
      </div>
      <div class="space-y-2">
        <Label :for="modelId">{{ modelLabel }}</Label>
        <Select v-model="model">
          <SelectTrigger :id="modelId">
            <SelectValue placeholder="Select model" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="m in GEMINI_MODELS" :key="m.value" :value="m.value">
              {{ m.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>

    <div class="rounded-lg bg-muted p-3">
      <p class="text-xs text-muted-foreground">
        <strong>Model Tips:</strong>
        <template v-for="(tip, i) in tips" :key="i">
          <br />• <span v-html="tip" />
        </template>
      </p>
    </div>

    <Button class="w-full sm:w-auto" :disabled="isSaving" @click="emit('save')">
      <template v-if="isSaving">
        <Spinner class="mr-2 size-4" />
        Saving...
      </template>
      <template v-else>
        <Save class="mr-2 size-4" />
        {{ saveLabel }}
      </template>
    </Button>
  </div>
</template>
