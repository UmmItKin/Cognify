import { useState, useEffect, useCallback } from "react"
import { toast } from "sonner"
import { useNavigate } from "react-router-dom"
import { Spinner } from "@/components/ui/spinner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Icon } from "@iconify/react"
import { isAuthenticated, getStoredUser } from "@/lib/api/auth"
import {
  getAdminLLMConfig,
  setActiveProvider,
  updateLLMProvider,
  updateGeminiKey,
  type AdminLLMConfigResponse,
} from "@/lib/api/settings"

// Provider metadata
const PROVIDER_INFO: Record<string, { name: string; description: string; url: string; models: { value: string; label: string }[] }> = {
  grok: {
    name: "Grok AI",
    description: "xAI's powerful language model with web search capabilities",
    url: "https://console.x.ai",
    models: [
      { value: "grok-3-latest", label: "Grok 3 Latest" },
      { value: "grok-3-mini-latest", label: "Grok 3 Mini (Faster)" },
      { value: "grok-4-0414", label: "Grok 4" },
    ],
  },
  openai: {
    name: "OpenAI",
    description: "GPT models from OpenAI or compatible APIs",
    url: "https://platform.openai.com",
    models: [
      { value: "gpt-4o", label: "GPT-4o" },
      { value: "gpt-4o-mini", label: "GPT-4o Mini" },
      { value: "gpt-4-turbo", label: "GPT-4 Turbo" },
      { value: "gpt-3.5-turbo", label: "GPT-3.5 Turbo" },
    ],
  },
  deepseek: {
    name: "DeepSeek",
    description: "Cost-effective AI with strong coding capabilities",
    url: "https://platform.deepseek.com",
    models: [
      { value: "deepseek-chat", label: "DeepSeek Chat" },
      { value: "deepseek-coder", label: "DeepSeek Coder" },
      { value: "deepseek-reasoner", label: "DeepSeek Reasoner" },
    ],
  },
  perplexity: {
    name: "Perplexity",
    description: "Best for web search and real-time information",
    url: "https://www.perplexity.ai/settings/api",
    models: [
      { value: "sonar", label: "Sonar" },
      { value: "sonar-pro", label: "Sonar Pro" },
      { value: "sonar-reasoning", label: "Sonar Reasoning" },
    ],
  },
}

const GEMINI_MODELS = [
  { value: "gemini-2.5-flash-preview-09-2025", label: "Gemini 2.5 Flash Preview ⭐" },
  { value: "gemini-1.5-pro-002", label: "Gemini 1.5 Pro (Latest)" },
  { value: "gemini-2.0-flash-exp", label: "Gemini 2.0 Flash (Experimental)" },
  { value: "gemini-1.5-flash", label: "Gemini 1.5 Flash" },
]

export function AdminSettings() {
  const navigate = useNavigate()
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState<string | null>(null)
  const [config, setConfig] = useState<AdminLLMConfigResponse | null>(null)
  
  // Local state for editing
  const [activeProvider, setActiveProviderState] = useState("")
  const [providerSettings, setProviderSettings] = useState<Record<string, { api_key: string; model: string; base_url?: string }>>({})
  const [geminiKey, setGeminiKey] = useState("")

  // Check admin access
  useEffect(() => {
    const user = getStoredUser()
    if (!isAuthenticated() || !user?.is_admin) {
      toast.error("Admin access required")
      navigate("/")
    }
  }, [navigate])

  // Load config
  const loadConfig = useCallback(async () => {
    try {
      const data = await getAdminLLMConfig()
      setConfig(data)
      setActiveProviderState(data.active_provider)
      setGeminiKey(data.gemini_api_key || "")
      
      // Initialize provider settings
      const settings: typeof providerSettings = {}
      for (const p of data.providers) {
        settings[p.id] = {
          api_key: p.api_key,
          model: p.model,
          base_url: p.base_url,
        }
      }
      setProviderSettings(settings)
    } catch (error) {
      toast.error("Failed to load settings", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadConfig()
  }, [loadConfig])

  // Save active provider
  const handleSetActiveProvider = async (provider: string) => {
    setIsSaving("provider")
    try {
      await setActiveProvider(provider)
      setActiveProviderState(provider)
      toast.success("Active provider updated", { description: PROVIDER_INFO[provider]?.name })
    } catch (error) {
      toast.error("Failed to update provider", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsSaving(null)
    }
  }

  // Save provider settings
  const handleSaveProvider = async (providerId: string) => {
    const settings = providerSettings[providerId]
    if (!settings) return

    setIsSaving(providerId)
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
      setIsSaving(null)
    }
  }

  // Save Gemini key
  const handleSaveGemini = async () => {
    setIsSaving("gemini")
    try {
      await updateGeminiKey(geminiKey)
      toast.success("Gemini API key saved")
    } catch (error) {
      toast.error("Failed to save Gemini key", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsSaving(null)
    }
  }

  // Update local provider settings
  const updateProviderSetting = (providerId: string, field: string, value: string) => {
    setProviderSettings(prev => ({
      ...prev,
      [providerId]: {
        ...prev[providerId],
        [field]: value,
      },
    }))
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-8" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 p-6 max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Icon icon="lucide:settings" className="size-6" />
          System Settings
        </h1>
        <p className="text-muted-foreground">
          Configure LLM API keys and models for all users
        </p>
      </div>

      {/* Active Provider Selection */}
      <div className="rounded-xl border bg-card p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Active LLM Provider</h2>
          <p className="text-sm text-muted-foreground">
            Select which provider to use for all LLM requests
          </p>
        </div>
        <Select 
          value={activeProvider} 
          onValueChange={handleSetActiveProvider}
          disabled={isSaving === "provider"}
        >
          <SelectTrigger className="w-full max-w-xs">
            <SelectValue placeholder="Select provider" />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(PROVIDER_INFO).map(([id, info]) => (
              <SelectItem key={id} value={id}>
                <div className="flex items-center gap-2">
                  <span>{info.name}</span>
                  {providerSettings[id]?.api_key && (
                    <Icon icon="lucide:check-circle" className="size-4 text-green-500" />
                  )}
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Provider Cards */}
      {Object.entries(PROVIDER_INFO).map(([providerId, info]) => {
        const settings = providerSettings[providerId] || { api_key: "", model: "" }
        const isActive = providerId === activeProvider
        
        return (
          <div 
            key={providerId} 
            className={`rounded-xl border bg-card p-6 space-y-4 ${isActive ? "ring-2 ring-primary" : ""}`}
          >
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  {info.name}
                  {isActive && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-primary/20 text-primary">
                      Active
                    </span>
                  )}
                  {settings.api_key && (
                    <Icon icon="lucide:key" className="size-4 text-green-500" />
                  )}
                </h3>
                <p className="text-sm text-muted-foreground">{info.description}</p>
              </div>
              <a
                href={info.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                Get API Key
                <Icon icon="lucide:external-link" className="size-3" />
              </a>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`${providerId}-key`}>API Key</Label>
                <Input
                  id={`${providerId}-key`}
                  type="password"
                  value={settings.api_key}
                  onChange={(e) => updateProviderSetting(providerId, "api_key", e.target.value)}
                  placeholder="Enter API key..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${providerId}-model`}>Model</Label>
                <Select 
                  value={settings.model || info.models[0]?.value} 
                  onValueChange={(v) => updateProviderSetting(providerId, "model", v)}
                >
                  <SelectTrigger id={`${providerId}-model`}>
                    <SelectValue placeholder="Select model" />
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
            </div>

            {/* OpenAI custom base URL */}
            {providerId === "openai" && (
              <div className="space-y-2">
                <Label htmlFor="openai-baseurl">Base URL (Optional - for OpenRouter, etc.)</Label>
                <Input
                  id="openai-baseurl"
                  type="text"
                  value={settings.base_url || ""}
                  onChange={(e) => updateProviderSetting(providerId, "base_url", e.target.value)}
                  placeholder="https://openrouter.ai/api/v1"
                />
              </div>
            )}

            <Button
              onClick={() => handleSaveProvider(providerId)}
              disabled={isSaving === providerId}
              className="w-full sm:w-auto"
            >
              {isSaving === providerId ? (
                <>
                  <Spinner className="mr-2 size-4" />
                  Saving...
                </>
              ) : (
                <>
                  <Icon icon="lucide:save" className="mr-2 size-4" />
                  Save {info.name} Settings
                </>
              )}
            </Button>
          </div>
        )
      })}

      {/* Gemini Section */}
      <div className="rounded-xl border bg-card p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              Google Gemini
              <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400">
                Lecture + Flashcard
              </span>
              {geminiKey && (
                <Icon icon="lucide:key" className="size-4 text-green-500" />
              )}
            </h3>
            <p className="text-sm text-muted-foreground">
              Required for Lecture Mode voice chat and Flashcard PDF processing
            </p>
          </div>
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-primary hover:underline flex items-center gap-1"
          >
            Get API Key
            <Icon icon="lucide:external-link" className="size-3" />
          </a>
        </div>

        <div className="space-y-2">
          <Label htmlFor="gemini-key">Gemini API Key</Label>
          <Input
            id="gemini-key"
            type="password"
            value={geminiKey}
            onChange={(e) => setGeminiKey(e.target.value)}
            placeholder="Enter Gemini API key..."
          />
        </div>

        <Button
          onClick={handleSaveGemini}
          disabled={isSaving === "gemini"}
          className="w-full sm:w-auto"
        >
          {isSaving === "gemini" ? (
            <>
              <Spinner className="mr-2 size-4" />
              Saving...
            </>
          ) : (
            <>
              <Icon icon="lucide:save" className="mr-2 size-4" />
              Save Gemini Key
            </>
          )}
        </Button>
      </div>

      {/* Info Notice */}
      <div className="rounded-lg bg-muted p-4">
        <p className="text-sm text-muted-foreground">
          <Icon icon="lucide:info" className="inline mr-2 size-4" />
          <strong>Note:</strong> These settings are shared across all users. API keys are stored securely on the server.
        </p>
      </div>
    </div>
  )
}
