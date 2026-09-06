<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { toast } from "vue-sonner"
import Button from "@/components/ui/Button.vue"
import Input from "@/components/ui/Input.vue"
import Spinner from "@/components/ui/Spinner.vue"
import Select from "@/components/ui/Select.vue"
import SelectContent from "@/components/ui/SelectContent.vue"
import SelectItem from "@/components/ui/SelectItem.vue"
import SelectTrigger from "@/components/ui/SelectTrigger.vue"
import SelectValue from "@/components/ui/SelectValue.vue"
import apa7Prompt from "@/prompts/apa7-reference.md?raw"

type WebSearchProvider = "grok" | "perplexity"

interface ApaResult {
  reference: string
  details: {
    author: string
    date: string
    title: string
    siteName: string
    url: string
    accessDate: string
  }
  type: string
}

/**
 * Unlike the other text tools this one still calls the providers directly
 * rather than going through callLLM(). It needs a web-search tool call
 * (xAI /v1/responses, Perplexity sonar), which the backend chat proxy does not
 * expose. Moving it behind the proxy needs a backend change first.
 */

const url = ref("")
const result = ref<ApaResult | null>(null)
const isLoading = ref(false)
const provider = ref<WebSearchProvider>("grok")

onMounted(() => {
  const saved = localStorage.getItem("apa-search-provider")
  if (saved === "grok" || saved === "perplexity") provider.value = saved
})

function onProviderChange(value: unknown) {
  const v = value as WebSearchProvider
  provider.value = v
  localStorage.setItem("apa-search-provider", v)
}

/**
 * The reference comes back with *asterisks* marking the italic run. The React
 * version pushed it straight into dangerouslySetInnerHTML, so any HTML the
 * model emitted (or that a hostile page title carried) executed. Escape first,
 * then apply only the one tag we actually want.
 */
const referenceHtml = computed(() => {
  const raw = result.value?.reference ?? ""
  const escaped = raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
  return escaped.replace(/\*([^*]+)\*/g, "<em>$1</em>")
})

async function handleGenerate() {
  const target = url.value.trim()

  if (!target) {
    toast.warning("Please enter a URL")
    return
  }
  if (!target.startsWith("http://") && !target.startsWith("https://")) {
    toast.error("Please enter a valid URL starting with http:// or https://")
    return
  }

  const apiKey =
    provider.value === "grok"
      ? localStorage.getItem("grok-api-key")
      : localStorage.getItem("perplexity-api-key")

  if (!apiKey) {
    toast.error(
      `Please set your ${provider.value === "grok" ? "Grok" : "Perplexity"} API key in Settings`
    )
    return
  }

  isLoading.value = true
  result.value = null

  try {
    let response: Response

    if (provider.value === "grok") {
      response = await fetch("https://api.x.ai/v1/responses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "grok-4-fast",
          instructions: apa7Prompt,
          input: `Generate APA 7th reference for this URL: ${target}`,
          tools: [{ type: "web_search" }],
        }),
      })
    } else {
      const perplexityModel = localStorage.getItem("perplexity-model") || "sonar"
      response = await fetch("https://api.perplexity.ai/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: perplexityModel,
          messages: [
            { role: "system", content: apa7Prompt },
            { role: "user", content: `Generate APA 7th reference for this URL: ${target}` },
          ],
        }),
      })
    }

    if (!response.ok) {
      console.error("APA request failed", response.status, await response.text())
      throw new Error(`Request failed (${response.status})`)
    }

    const data = await response.json()
    let content = ""

    if (provider.value === "grok") {
      if (data.output_text) {
        content = data.output_text
      } else if (Array.isArray(data.output)) {
        const msg = data.output.find((o: { type?: string }) => o.type === "message")
        const text = msg?.content?.find(
          (c: { type?: string }) => c.type === "output_text" || c.type === "text"
        )
        content = text?.text || ""
      }
    } else {
      content = data.choices?.[0]?.message?.content || ""
    }

    if (!content) throw new Error("No content in AI response")

    let jsonString = content.trim()
    const fenced = jsonString.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/)
    if (fenced) {
      jsonString = fenced[1]
    } else {
      const bare = jsonString.match(/\{[\s\S]*\}/)
      if (bare) jsonString = bare[0]
    }

    try {
      result.value = JSON.parse(jsonString.trim()) as ApaResult
      toast.success("Reference generated!")
    } catch {
      throw new Error("Failed to parse AI response")
    }
  } catch (error) {
    toast.error("Generation failed", {
      description: error instanceof Error ? error.message : "Unknown error",
    })
  } finally {
    isLoading.value = false
  }
}

function copyReference() {
  if (!result.value?.reference) return
  navigator.clipboard.writeText(result.value.reference.replace(/\*/g, ""))
  toast.success("Reference copied!")
}
</script>

<template>
  <div class="flex flex-col items-center justify-center min-h-[60vh] space-y-8 px-4">
    <div class="text-center space-y-2">
      <h1 class="text-3xl font-bold text-primary">APA 7th Reference Generator</h1>
      <p class="text-muted-foreground">
        Enter a URL to generate an APA 7th edition reference
      </p>
    </div>

    <div class="w-full max-w-2xl">
      <div class="flex items-center gap-3 justify-center">
        <span class="text-sm text-muted-foreground">Web Search Provider:</span>
        <Select :model-value="provider" @update:model-value="onProviderChange">
          <SelectTrigger class="w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="grok">Grok-4-fast (xAI)</SelectItem>
            <SelectItem value="perplexity">Perplexity AI</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>

    <div class="w-full max-w-2xl">
      <div class="flex gap-2">
        <Input
          v-model="url"
          placeholder="Enter URL (e.g., https://example.com/article)"
          class="flex-1 h-12 text-base"
          :disabled="isLoading"
          @keyup.enter="!isLoading && handleGenerate()"
        />
        <Button :disabled="isLoading || !url.trim()" class="h-12 px-6" @click="handleGenerate">
          <Spinner v-if="isLoading" class="size-5" />
          <template v-else>Generate</template>
        </Button>
      </div>
    </div>

    <div v-if="result" class="w-full max-w-2xl space-y-4">
      <div class="p-6 rounded-lg border border-border bg-card overflow-hidden">
        <div class="flex items-start justify-between gap-4">
          <div class="flex-1 min-w-0">
            <h3 class="text-sm font-medium text-muted-foreground mb-2">APA 7th Reference</h3>
            <!-- APA capitalisation is load-bearing, so this must not lowercase.
                 referenceHtml is HTML-escaped before the <em> tags go in. -->
            <p
              class="preserve-case text-base leading-relaxed break-words"
              v-html="referenceHtml"
            />
          </div>
          <Button variant="outline" size="sm" class="shrink-0" @click="copyReference">
            Copy
          </Button>
        </div>
      </div>

      <div class="p-4 rounded-lg border border-border bg-muted/30">
        <h3 class="text-sm font-medium text-muted-foreground mb-3">Reference Details</h3>
        <div class="preserve-case grid grid-cols-2 gap-3 text-sm">
          <div>
            <span class="text-muted-foreground">Type:</span>
            <span class="ml-2 capitalize">{{ result.type }}</span>
          </div>
          <div>
            <span class="text-muted-foreground">Author:</span>
            <span class="ml-2">{{ result.details.author || "N/A" }}</span>
          </div>
          <div>
            <span class="text-muted-foreground">Date:</span>
            <span class="ml-2">{{ result.details.date || "N/A" }}</span>
          </div>
          <div>
            <span class="text-muted-foreground">Site:</span>
            <span class="ml-2">{{ result.details.siteName || "N/A" }}</span>
          </div>
          <div class="col-span-2">
            <span class="text-muted-foreground">Title:</span>
            <span class="ml-2">{{ result.details.title || "N/A" }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
