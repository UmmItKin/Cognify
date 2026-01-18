import { useState, useEffect, useCallback } from "react"
import { toast } from "sonner"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Icon } from "@iconify/react"
import { isAuthenticated, getStoredUser } from "@/lib/api/auth"
import {
  getAdminLLMConfig,
  setActiveProvider,
  updateLLMProvider,
  updateGeminiSettings,
  type AdminLLMConfigResponse,
} from "@/lib/api/settings"
import { AuthProvider } from "@/hooks/use-auth"

// Provider metadata for LLM tab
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

// Gemini models for Flashcard
const GEMINI_FLASHCARD_MODELS = [
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash ⭐ (Recommended)" },
  { value: "gemini-2.0-flash-lite", label: "Gemini 2.0 Flash Lite (Faster)" },
  { value: "gemini-1.5-pro", label: "Gemini 1.5 Pro (Best Quality)" },
  { value: "gemini-1.5-flash", label: "Gemini 1.5 Flash" },
  { value: "gemini-2.5-flash-preview-05-20", label: "Gemini 2.5 Flash Preview" },
]

// Gemini models for Exam Paper
const GEMINI_EXAM_MODELS = [
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash ⭐ (Recommended)" },
  { value: "gemini-2.0-flash-lite", label: "Gemini 2.0 Flash Lite (Faster)" },
  { value: "gemini-1.5-pro", label: "Gemini 1.5 Pro (Best Quality)" },
  { value: "gemini-1.5-flash", label: "Gemini 1.5 Flash" },
  { value: "gemini-2.5-flash-preview-05-20", label: "Gemini 2.5 Flash Preview" },
]

// Gemini models for Lecture (voice)
const GEMINI_LECTURE_MODELS = [
  { value: "gemini-2.5-flash-native-audio-preview-09-2025", label: "Gemini 2.5 Flash Native Audio ⭐" },
]

function AdminSettingsContent() {
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState<string | null>(null)
  const [config, setConfig] = useState<AdminLLMConfigResponse | null>(null)
  
  // LLM Provider state
  const [activeProvider, setActiveProviderState] = useState("")
  const [providerSettings, setProviderSettings] = useState<Record<string, { api_key: string; model: string; base_url?: string }>>({})
  
  // Gemini state
  const [geminiKey, setGeminiKey] = useState("")
  const [geminiFlashcardModel, setGeminiFlashcardModel] = useState("gemini-2.0-flash")
  const [geminiExamModel, setGeminiExamModel] = useState("gemini-2.0-flash")

  // Check admin access
  useEffect(() => {
    const user = getStoredUser()
    if (!isAuthenticated() || !user?.is_admin) {
      toast.error("Admin access required")
      window.location.href = "/"
    }
  }, [])

  // Load config
  const loadConfig = useCallback(async () => {
    try {
      const data = await getAdminLLMConfig()
      setConfig(data)
      setActiveProviderState(data.active_provider)
      setGeminiKey(data.gemini_api_key || "")
      setGeminiFlashcardModel(data.gemini_flashcard_model || "gemini-2.0-flash")
      setGeminiExamModel(data.gemini_exam_model || data.gemini_flashcard_model || "gemini-2.0-flash")
      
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

  // Save Gemini flashcard settings
  const handleSaveFlashcard = async () => {
    setIsSaving("flashcard")
    try {
      await updateGeminiSettings(geminiKey, geminiFlashcardModel, geminiExamModel)
      toast.success("Flashcard settings saved")
    } catch (error) {
      toast.error("Failed to save settings", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsSaving(null)
    }
  }

  // Save Gemini exam settings
  const handleSaveExam = async () => {
    setIsSaving("exam")
    try {
      await updateGeminiSettings(geminiKey, geminiFlashcardModel, geminiExamModel)
      toast.success("Exam paper settings saved")
    } catch (error) {
      toast.error("Failed to save settings", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsSaving(null)
    }
  }

  // Save Gemini API key only (for Lecture)
  const handleSaveLecture = async () => {
    setIsSaving("lecture")
    try {
      await updateGeminiSettings(geminiKey, geminiFlashcardModel, geminiExamModel)
      toast.success("Lecture settings saved")
    } catch (error) {
      toast.error("Failed to save settings", {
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
    <div className="flex flex-col gap-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Icon icon="lucide:settings" className="size-6" />
          System Settings
        </h1>
        <p className="text-muted-foreground">
          Configure AI models for different features
        </p>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="llm" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="llm" className="flex items-center gap-2">
            <Icon icon="lucide:brain" className="size-4" />
            <span className="hidden sm:inline">LLM Providers</span>
            <span className="sm:hidden">LLM</span>
          </TabsTrigger>
          <TabsTrigger value="flashcard" className="flex items-center gap-2">
            <Icon icon="lucide:layers" className="size-4" />
            <span className="hidden sm:inline">Flashcard</span>
            <span className="sm:hidden">Flash</span>
          </TabsTrigger>
          <TabsTrigger value="exam" className="flex items-center gap-2">
            <Icon icon="lucide:clipboard-list" className="size-4" />
            <span className="hidden sm:inline">Exam Paper</span>
            <span className="sm:hidden">Exam</span>
          </TabsTrigger>
          <TabsTrigger value="lecture" className="flex items-center gap-2">
            <Icon icon="lucide:mic" className="size-4" />
            <span className="hidden sm:inline">Lecture Mode</span>
            <span className="sm:hidden">Lecture</span>
          </TabsTrigger>
        </TabsList>

        {/* LLM Providers Tab */}
        <TabsContent value="llm" className="space-y-6 mt-6">
          <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 p-4">
            <p className="text-sm text-blue-400">
              <Icon icon="lucide:info" className="inline mr-2 size-4" />
              These providers are used for <strong>Document Tools</strong>, <strong>Translate</strong>, <strong>Word Finder</strong>, and other text processing features.
            </p>
          </div>

          {/* Active Provider Selection */}
          <div className="rounded-xl border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Active LLM Provider</h2>
              <p className="text-sm text-muted-foreground">
                Select which provider to use for text processing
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
                      Save {info.name}
                    </>
                  )}
                </Button>
              </div>
            )
          })}
        </TabsContent>

        {/* Flashcard Tab */}
        <TabsContent value="flashcard" className="space-y-6 mt-6">
          <div className="rounded-lg bg-purple-500/10 border border-purple-500/20 p-4">
            <p className="text-sm text-purple-400">
              <Icon icon="lucide:info" className="inline mr-2 size-4" />
              Flashcard Generator uses <strong>Google Gemini</strong> for PDF processing and flashcard generation.
            </p>
          </div>

          <div className="rounded-xl border bg-card p-6 space-y-6">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Icon icon="lucide:layers" className="size-5" />
                  Flashcard Generator Settings
                  {geminiKey && (
                    <Icon icon="lucide:check-circle" className="size-4 text-green-500" />
                  )}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Configure Gemini model for PDF flashcard generation
                </p>
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                Get Gemini API Key
                <Icon icon="lucide:external-link" className="size-3" />
              </a>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="flashcard-gemini-key">Gemini API Key</Label>
                <Input
                  id="flashcard-gemini-key"
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="Enter Gemini API key..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="flashcard-model">Flashcard Model</Label>
                <Select 
                  value={geminiFlashcardModel} 
                  onValueChange={setGeminiFlashcardModel}
                >
                  <SelectTrigger id="flashcard-model">
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent>
                    {GEMINI_FLASHCARD_MODELS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-lg bg-muted p-3">
              <p className="text-xs text-muted-foreground">
                <strong>Model Tips:</strong>
                <br />• <strong>Gemini 2.0 Flash</strong> - Best balance of speed and quality
                <br />• <strong>Gemini 1.5 Pro</strong> - Best for complex PDFs
                <br />• <strong>Gemini 2.0 Flash Lite</strong> - Fastest, for simple content
              </p>
            </div>

            <Button
              onClick={handleSaveFlashcard}
              disabled={isSaving === "flashcard"}
              className="w-full sm:w-auto"
            >
              {isSaving === "flashcard" ? (
                <>
                  <Spinner className="mr-2 size-4" />
                  Saving...
                </>
              ) : (
                <>
                  <Icon icon="lucide:save" className="mr-2 size-4" />
                  Save Flashcard Settings
                </>
              )}
            </Button>
          </div>
        </TabsContent>

        {/* Exam Paper Tab */}
        <TabsContent value="exam" className="space-y-6 mt-6">
          <div className="rounded-lg bg-orange-500/10 border border-orange-500/20 p-4">
            <p className="text-sm text-orange-400">
              <Icon icon="lucide:info" className="inline mr-2 size-4" />
              Exam Paper Generator uses <strong>Google Gemini</strong> for PDF processing and exam question generation.
            </p>
          </div>

          <div className="rounded-xl border bg-card p-6 space-y-6">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Icon icon="lucide:clipboard-list" className="size-5" />
                  Exam Paper Generator Settings
                  {geminiKey && (
                    <Icon icon="lucide:check-circle" className="size-4 text-green-500" />
                  )}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Configure Gemini model for exam paper generation from lecture notes
                </p>
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                Get Gemini API Key
                <Icon icon="lucide:external-link" className="size-3" />
              </a>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="exam-gemini-key">Gemini API Key</Label>
                <Input
                  id="exam-gemini-key"
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="Enter Gemini API key..."
                />
                <p className="text-xs text-muted-foreground">
                  Same API key is shared with Flashcard and Lecture
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="exam-model">Exam Paper Model</Label>
                <Select 
                  value={geminiExamModel} 
                  onValueChange={setGeminiExamModel}
                >
                  <SelectTrigger id="exam-model">
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent>
                    {GEMINI_EXAM_MODELS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-lg bg-muted p-3">
              <p className="text-xs text-muted-foreground">
                <strong>Model Tips:</strong>
                <br />• <strong>Gemini 2.0 Flash</strong> - Best balance of speed and quality for exam generation
                <br />• <strong>Gemini 1.5 Pro</strong> - Best for complex lecture notes with many topics
                <br />• <strong>Gemini 2.0 Flash Lite</strong> - Fastest, for quick exam drafts
              </p>
            </div>

            <Button
              onClick={handleSaveExam}
              disabled={isSaving === "exam"}
              className="w-full sm:w-auto"
            >
              {isSaving === "exam" ? (
                <>
                  <Spinner className="mr-2 size-4" />
                  Saving...
                </>
              ) : (
                <>
                  <Icon icon="lucide:save" className="mr-2 size-4" />
                  Save Exam Paper Settings
                </>
              )}
            </Button>
          </div>
        </TabsContent>

        {/* Lecture Mode Tab */}
        <TabsContent value="lecture" className="space-y-6 mt-6">
          <div className="rounded-lg bg-green-500/10 border border-green-500/20 p-4">
            <p className="text-sm text-green-400">
              <Icon icon="lucide:info" className="inline mr-2 size-4" />
              Lecture Mode uses <strong>Gemini Live API</strong> for real-time voice conversation.
            </p>
          </div>

          <div className="rounded-xl border bg-card p-6 space-y-6">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Icon icon="lucide:mic" className="size-5" />
                  Lecture Mode Settings
                  {geminiKey && (
                    <Icon icon="lucide:check-circle" className="size-4 text-green-500" />
                  )}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Configure Gemini for voice-to-voice conversation
                </p>
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                Get Gemini API Key
                <Icon icon="lucide:external-link" className="size-3" />
              </a>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="lecture-gemini-key">Gemini API Key</Label>
                <Input
                  id="lecture-gemini-key"
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="Enter Gemini API key..."
                />
                <p className="text-xs text-muted-foreground">
                  Same API key is shared with Flashcard
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="lecture-model">Lecture Model</Label>
                <Select value={GEMINI_LECTURE_MODELS[0].value} disabled>
                  <SelectTrigger id="lecture-model">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GEMINI_LECTURE_MODELS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Only native audio model is supported for voice chat
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-muted p-3">
              <p className="text-xs text-muted-foreground">
                <strong>Note:</strong> Lecture Mode requires the Gemini 2.5 Flash Native Audio model for real-time voice processing. This model is fixed and cannot be changed.
              </p>
            </div>

            <Button
              onClick={handleSaveLecture}
              disabled={isSaving === "lecture"}
              className="w-full sm:w-auto"
            >
              {isSaving === "lecture" ? (
                <>
                  <Spinner className="mr-2 size-4" />
                  Saving...
                </>
              ) : (
                <>
                  <Icon icon="lucide:save" className="mr-2 size-4" />
                  Save Lecture Settings
                </>
              )}
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* Info Notice */}
      <div className="rounded-lg bg-muted p-4">
        <p className="text-sm text-muted-foreground">
          <Icon icon="lucide:shield" className="inline mr-2 size-4" />
          <strong>Security:</strong> API keys are stored securely on the server and shared across all users.
        </p>
      </div>
    </div>
  )
}

export function AdminSettings() {
  return (
    <AuthProvider>
      <AdminSettingsContent />
    </AuthProvider>
  )
}
