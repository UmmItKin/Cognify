import { useState, useEffect } from "react"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip"
import { Info } from "lucide-react"
import {
  type Provider,
  PROVIDERS,
  getActiveProvider,
  setActiveProvider,
  getProviderConfig,
  setProviderConfig,
  getUseCustomUrl,
  setUseCustomUrl,
  callLLM,
} from "@/lib/api/config"

// Provider-specific info for UI
const PROVIDER_UI: Record<Provider, { title: string; url: string; urlLabel: string; description: string }> = {
  grok: {
    title: "Grok AI Setup (by xAI)",
    url: "https://console.x.ai",
    urlLabel: "console.x.ai",
    description: "grok-3 is balanced, grok-3-mini is faster/cheaper, grok-4-fast supports web search.",
  },
  openai: {
    title: "OpenAI Compatible",
    url: "https://platform.openai.com",
    urlLabel: "platform.openai.com",
    description: "Works with OpenAI API and compatible providers like OpenRouter.",
  },
  deepseek: {
    title: "DeepSeek AI",
    url: "https://platform.deepseek.com",
    urlLabel: "platform.deepseek.com",
    description: "Cost-effective AI with strong coding and reasoning capabilities.",
  },
  perplexity: {
    title: "Perplexity AI",
    url: "https://www.perplexity.ai/settings/api",
    urlLabel: "perplexity.ai/settings/api",
    description: "Best for web search and real-time information retrieval.",
  },
}

// Reusable provider config card
function ProviderCard({
  provider,
  apiKey,
  model,
  customUrl,
  useCustom,
  onApiKeyChange,
  onModelChange,
  onCustomUrlChange,
  onUseCustomChange,
}: {
  provider: Provider
  apiKey: string
  model: string
  customUrl?: string
  useCustom?: boolean
  onApiKeyChange: (key: string) => void
  onModelChange: (model: string) => void
  onCustomUrlChange?: (url: string) => void
  onUseCustomChange?: (use: boolean) => void
}) {
  const info = PROVIDERS[provider]
  const ui = PROVIDER_UI[provider]

  return (
    <div className="space-y-4 p-4 border border-border rounded-lg">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold">{ui.title}</h3>
        <p className="text-sm text-muted-foreground">
          Get your API key from{" "}
          <a href={ui.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">
            {ui.urlLabel}
          </a>
        </p>
      </div>

      {/* API Key */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <label htmlFor={`${provider}-api-key`} className="text-sm font-medium">
            {info.name} API Key
          </label>
          <Tooltip>
            <TooltipTrigger asChild>
              <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
            </TooltipTrigger>
            <TooltipContent side="right" className="max-w-xs">
              {ui.description}
            </TooltipContent>
          </Tooltip>
        </div>
        <input
          id={`${provider}-api-key`}
          type="password"
          value={apiKey}
          onChange={(e) => onApiKeyChange(e.target.value)}
          placeholder={`Enter your ${info.name} API key...`}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
      </div>

      {/* Model Selection */}
      <div className="space-y-2">
        <label htmlFor={`${provider}-model`} className="text-sm font-medium">
          {info.name} Model
        </label>
        <Select value={model} onValueChange={onModelChange}>
          <SelectTrigger id={`${provider}-model`} className="w-full">
            <SelectValue placeholder="Select a model" />
          </SelectTrigger>
          <SelectContent>
            {info.models.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Custom URL (OpenAI only) */}
      {provider === "openai" && onCustomUrlChange && onUseCustomChange && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="use-custom-url"
              checked={useCustom}
              onChange={(e) => onUseCustomChange(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300"
            />
            <label htmlFor="use-custom-url" className="text-sm font-medium">
              Use Custom Base URL (for OpenRouter, etc.)
            </label>
          </div>
          {useCustom && (
            <input
              type="text"
              value={customUrl}
              onChange={(e) => onCustomUrlChange(e.target.value)}
              placeholder="https://openrouter.ai/api/v1/chat/completions"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          )}
        </div>
      )}
    </div>
  )
}

export function SettingsForm() {
  const [isLoading, setIsLoading] = useState(false)
  const [priority, setPriority] = useState<Provider>("grok")

  // All provider configs in one state object
  const [configs, setConfigs] = useState<Record<Provider, { apiKey: string; model: string }>>({
    grok: { apiKey: "", model: PROVIDERS.grok.defaultModel },
    openai: { apiKey: "", model: PROVIDERS.openai.defaultModel },
    deepseek: { apiKey: "", model: PROVIDERS.deepseek.defaultModel },
    perplexity: { apiKey: "", model: PROVIDERS.perplexity.defaultModel },
  })

  // Gemini API key and model (for Lecture Mode and Flashcard PDF)
  const [geminiApiKey, setGeminiApiKey] = useState("")
  const [geminiFlashcardModel, setGeminiFlashcardModel] = useState("gemini-2.5-flash-preview-09-2025")

  const [customUrl, setCustomUrl] = useState("")
  const [useCustom, setUseCustom] = useState(false)

  // Load from localStorage on mount
  useEffect(() => {
    setPriority(getActiveProvider())
    setUseCustom(getUseCustomUrl())

    const loaded: typeof configs = {} as typeof configs
    for (const p of Object.keys(PROVIDERS) as Provider[]) {
      const config = getProviderConfig(p)
      loaded[p] = { apiKey: config.apiKey, model: config.model }
      if (p === "openai") {
        setCustomUrl(config.baseUrl !== PROVIDERS.openai.defaultBaseUrl ? config.baseUrl : "")
      }
    }
    setConfigs(loaded)
    
    // Load Gemini API key and model separately
    setGeminiApiKey(localStorage.getItem("gemini-api-key") || "")
    setGeminiFlashcardModel(localStorage.getItem("gemini-flashcard-model") || "gemini-2.5-flash-preview-09-2025")
  }, [])

  const updateConfig = (provider: Provider, field: "apiKey" | "model", value: string) => {
    setConfigs((prev) => ({
      ...prev,
      [provider]: { ...prev[provider], [field]: value },
    }))
  }

  const handleSave = () => {
    // Save all configs
    for (const p of Object.keys(PROVIDERS) as Provider[]) {
      setProviderConfig(p, configs[p])
    }

    // Save OpenAI custom URL
    if (useCustom && customUrl.trim()) {
      setProviderConfig("openai", { baseUrl: customUrl })
    }
    setUseCustomUrl(useCustom)
    setActiveProvider(priority)
    
    // Save Gemini API key and model separately
    localStorage.setItem("gemini-api-key", geminiApiKey)
    localStorage.setItem("gemini-flashcard-model", geminiFlashcardModel)

    // Check if at least one API is configured
    const hasAnyKey = Object.values(configs).some((c) => c.apiKey.trim())
    if (!hasAnyKey) {
      toast.warning("No API Key", { description: "Please enter at least one API key" })
      return
    }

    toast.success("Saved Successfully!", {
      description: `Priority: ${PROVIDERS[priority].name}`,
    })
  }

  const handleClear = () => {
    const empty: typeof configs = {} as typeof configs
    for (const p of Object.keys(PROVIDERS) as Provider[]) {
      empty[p] = { apiKey: "", model: PROVIDERS[p].defaultModel }
      setProviderConfig(p, { apiKey: "" })
    }
    setConfigs(empty)
    toast.success("All API Keys Cleared")
  }

  const handleTest = async () => {
    const config = configs[priority]
    if (!config.apiKey.trim()) {
      toast.warning("Empty API Key", {
        description: `Please enter ${PROVIDERS[priority].name} API key first`,
      })
      return
    }

    // Save current config before testing
    setProviderConfig(priority, config)
    if (priority === "openai" && useCustom && customUrl) {
      setProviderConfig("openai", { baseUrl: customUrl })
      setUseCustomUrl(true)
    }
    setActiveProvider(priority)

    setIsLoading(true)
    try {
      const response = await callLLM(
        "You are a test assistant.",
        "Testing. Just say hi and hello world and nothing else.",
        { temperature: 0 }
      )

      if (response.ok) {
        const data = await response.json()
        toast.success("API Key Valid!", {
          description: data.choices?.[0]?.message?.content || "Connection successful",
        })
      } else {
        const errorData = await response.json().catch(() => ({}))
        toast.error(`API Test Failed (${response.status})`, {
          description: errorData.error?.message || response.statusText,
          duration: 10000,
        })
      }
    } catch (error) {
      toast.error("Connection Error", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="max-w-2xl" suppressHydrationWarning>
      <div className="space-y-6">
        {/* API Priority Selection */}
        <div className="space-y-3">
          <h2 className="text-xl font-semibold">API Priority</h2>
          <p className="text-sm text-muted-foreground">
            Configure your API keys below, then select which provider to use.
          </p>
          <Select value={priority} onValueChange={(v: Provider) => setPriority(v)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select priority API" />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
                <SelectItem key={p} value={p}>
                  {PROVIDERS[p].name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Provider Cards */}
        <ProviderCard
          provider="grok"
          apiKey={configs.grok.apiKey}
          model={configs.grok.model}
          onApiKeyChange={(v) => updateConfig("grok", "apiKey", v)}
          onModelChange={(v) => updateConfig("grok", "model", v)}
        />

        <ProviderCard
          provider="deepseek"
          apiKey={configs.deepseek.apiKey}
          model={configs.deepseek.model}
          onApiKeyChange={(v) => updateConfig("deepseek", "apiKey", v)}
          onModelChange={(v) => updateConfig("deepseek", "model", v)}
        />

        <ProviderCard
          provider="perplexity"
          apiKey={configs.perplexity.apiKey}
          model={configs.perplexity.model}
          onApiKeyChange={(v) => updateConfig("perplexity", "apiKey", v)}
          onModelChange={(v) => updateConfig("perplexity", "model", v)}
        />

        <ProviderCard
          provider="openai"
          apiKey={configs.openai.apiKey}
          model={configs.openai.model}
          customUrl={customUrl}
          useCustom={useCustom}
          onApiKeyChange={(v) => updateConfig("openai", "apiKey", v)}
          onModelChange={(v) => updateConfig("openai", "model", v)}
          onCustomUrlChange={setCustomUrl}
          onUseCustomChange={setUseCustom}
        />

        {/* Gemini - Separate Section */}
        <div className="border border-border rounded-lg p-4 space-y-4 bg-card/50">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-medium flex items-center gap-2">
                Google Gemini
                <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400 border border-purple-500/30">
                  Lecture + Flashcard PDF
                </span>
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Required for Lecture Mode voice chat and Flashcard PDF processing
              </p>
            </div>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-primary hover:underline"
            >
              aistudio.google.com/apikey
            </a>
          </div>
          <div className="space-y-2">
            <label className="text-sm text-muted-foreground">API Key</label>
            <input
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder="Enter Gemini API key..."
              className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm text-muted-foreground">Flashcard Model</label>
            <Select value={geminiFlashcardModel} onValueChange={setGeminiFlashcardModel}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gemini-2.5-flash-preview-09-2025">Gemini 2.5 Flash Preview (Latest) ⭐</SelectItem>
                <SelectItem value="gemini-1.5-pro-002">Gemini 1.5 Pro (Latest)</SelectItem>
                <SelectItem value="gemini-1.5-pro">Gemini 1.5 Pro</SelectItem>
                <SelectItem value="gemini-2.0-flash-exp">Gemini 2.0 Flash (Experimental)</SelectItem>
                <SelectItem value="gemini-2.0-flash-thinking-exp">Gemini 2.0 Flash Thinking</SelectItem>
                <SelectItem value="gemini-1.5-flash">Gemini 1.5 Flash</SelectItem>
                <SelectItem value="gemini-1.5-flash-8b">Gemini 1.5 Flash-8B</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Model used for PDF flashcard generation</p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={handleSave}
            className="flex-1 h-10 px-4 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90 transition-colors"
          >
            Save Settings
          </button>
          <button
            onClick={handleTest}
            disabled={isLoading}
            className="flex-1 h-10 px-4 bg-secondary text-secondary-foreground rounded-md font-medium hover:bg-secondary/80 transition-colors disabled:opacity-50"
          >
            {isLoading ? <Spinner className="mx-auto" /> : "Test Connection"}
          </button>
          <button
            onClick={handleClear}
            className="h-10 px-4 border border-destructive text-destructive rounded-md font-medium hover:bg-destructive/10 transition-colors"
          >
            Clear All
          </button>
        </div>

        {/* Security Notice */}
        <div className="p-4 bg-muted rounded-lg">
          <p className="text-sm text-muted-foreground">
            <strong>Security:</strong> API keys are stored locally in your browser and never sent to our servers.
          </p>
        </div>
      </div>
    </div>
  )
}
