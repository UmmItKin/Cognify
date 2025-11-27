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

const GROK_MODELS = [
  { value: "grok-3", label: "grok-3" },
  { value: "grok-3-mini", label: "grok-3-mini" },
  { value: "grok-4-fast", label: "grok-4-fast (Web Search Supported)" },
  { value: "grok-4-fast-reasoning", label: "grok-4-fast-reasoning" },
  { value: "grok-4-fast-non-reasoning", label: "grok-4-fast-non-reasoning" },
]

const OPENAI_MODELS = [
  { value: "claude-opus-4-5-20251101", label: "Claude Opus 4.5" },
  { value: "gpt-5.1", label: "GPT-5.1" },
  { value: "gpt-5.1-pro", label: "GPT-5.1 Pro" },
  { value: "gpt-5", label: "GPT-5" },
  { value: "o4-mini", label: "o4-mini" },
  { value: "o3-mini", label: "o3-mini" },
  { value: "gpt-4.1", label: "GPT-4.1" },
  { value: "gpt-4o", label: "GPT-4o" },
  { value: "gpt-4o-mini", label: "GPT-4o Mini" },
  { value: "gpt-4-turbo", label: "GPT-4 Turbo" },
  { value: "gpt-3.5-turbo", label: "GPT-3.5 Turbo" },
]

const DEEPSEEK_MODELS = [
  { value: "deepseek-chat", label: "DeepSeek Chat (Recommended)" },
  { value: "deepseek-reasoner", label: "DeepSeek Reasoner" },
]

const PERPLEXITY_MODELS = [
  { value: "sonar", label: "Sonar (Recommended)" },
  { value: "sonar-pro", label: "Sonar Pro" },
  { value: "sonar-reasoning", label: "Sonar Reasoning" },
  { value: "sonar-reasoning-pro", label: "Sonar Reasoning Pro" },
]

export function SettingsForm() {
  const [apiKey, setApiKey] = useState("")
  const [selectedModel, setSelectedModel] = useState("grok-3-mini")
  const [isLoading, setIsLoading] = useState(false)
  
  // OpenAI settings
  const [openaiKey, setOpenaiKey] = useState("")
  const [openaiModel, setOpenaiModel] = useState("gpt-4o-mini")
  const [customBaseURL, setCustomBaseURL] = useState("")
  const [useCustomURL, setUseCustomURL] = useState(false)
  
  // DeepSeek settings
  const [deepseekKey, setDeepseekKey] = useState("")
  const [deepseekModel, setDeepseekModel] = useState("deepseek-chat")
  
  // Perplexity settings
  const [perplexityKey, setPerplexityKey] = useState("")
  const [perplexityModel, setPerplexityModel] = useState("sonar")
  
  // Priority setting
  const [apiPriority, setApiPriority] = useState<"grok" | "openai" | "deepseek" | "perplexity">("grok")

  useEffect(() => {
    const savedKey = localStorage.getItem("grok-api-key")
    const savedModel = localStorage.getItem("grok-model")
    const savedPriority = localStorage.getItem("api-priority") as "grok" | "openai" | "deepseek" | "perplexity" | null
    const savedOpenAIKey = localStorage.getItem("openai-api-key")
    const savedOpenAIModel = localStorage.getItem("openai-model")
    const savedBaseURL = localStorage.getItem("openai-base-url")
    const savedUseCustomURL = localStorage.getItem("use-custom-url")
    const savedDeepSeekKey = localStorage.getItem("deepseek-api-key")
    const savedDeepSeekModel = localStorage.getItem("deepseek-model")
    const savedPerplexityKey = localStorage.getItem("perplexity-api-key")
    const savedPerplexityModel = localStorage.getItem("perplexity-model")
    
    if (savedKey) {
      setApiKey(savedKey)
    }
    if (savedModel) {
      setSelectedModel(savedModel)
    }
    if (savedPriority) {
      setApiPriority(savedPriority)
    }
    if (savedOpenAIKey) {
      setOpenaiKey(savedOpenAIKey)
    }
    if (savedOpenAIModel) {
      setOpenaiModel(savedOpenAIModel)
    }
    if (savedBaseURL) {
      setCustomBaseURL(savedBaseURL)
    }
    if (savedUseCustomURL) {
      setUseCustomURL(savedUseCustomURL === "true")
    }
    if (savedDeepSeekKey) {
      setDeepseekKey(savedDeepSeekKey)
    }
    if (savedDeepSeekModel) {
      setDeepseekModel(savedDeepSeekModel)
    }
    if (savedPerplexityKey) {
      setPerplexityKey(savedPerplexityKey)
    }
    if (savedPerplexityModel) {
      setPerplexityModel(savedPerplexityModel)
    }
  }, [])

  const handleSave = () => {
    // Save both APIs if configured
    if (apiKey.trim()) {
      localStorage.setItem("grok-api-key", apiKey)
      localStorage.setItem("grok-model", selectedModel)
    }
    
    if (openaiKey.trim()) {
      localStorage.setItem("openai-api-key", openaiKey)
      localStorage.setItem("openai-model", openaiModel)
      if (useCustomURL && customBaseURL.trim()) {
        localStorage.setItem("openai-base-url", customBaseURL)
        localStorage.setItem("use-custom-url", "true")
      } else {
        localStorage.removeItem("openai-base-url")
        localStorage.setItem("use-custom-url", "false")
      }
    }
    
    if (deepseekKey.trim()) {
      localStorage.setItem("deepseek-api-key", deepseekKey)
      localStorage.setItem("deepseek-model", deepseekModel)
    }
    
    if (perplexityKey.trim()) {
      localStorage.setItem("perplexity-api-key", perplexityKey)
      localStorage.setItem("perplexity-model", perplexityModel)
    }
    
    // Save priority setting
    localStorage.setItem("api-priority", apiPriority)
    
    // Check if at least one API is configured
    if (!apiKey.trim() && !openaiKey.trim() && !deepseekKey.trim() && !perplexityKey.trim()) {
      toast.warning("No API Key", {
        description: "Please enter at least one API key",
      })
      return
    }
    
    const priorityName = apiPriority === "grok" ? "Grok AI" : apiPriority === "deepseek" ? "DeepSeek" : apiPriority === "perplexity" ? "Perplexity AI" : "OpenAI"
    toast.success("Saved Successfully!", {
      description: `Your API settings have been saved. Priority: ${priorityName}`,
    })
  }

  const handleClear = () => {
    setApiKey("")
    setOpenaiKey("")
    setDeepseekKey("")
    setPerplexityKey("")
    localStorage.removeItem("grok-api-key")
    localStorage.removeItem("openai-api-key")
    localStorage.removeItem("deepseek-api-key")
    localStorage.removeItem("perplexity-api-key")
    toast.success("All API Keys Cleared", {
      description: "All API keys have been removed from local storage",
    })
  }

  const handleTest = async () => {
    let currentKey = apiKey
    let currentModel = selectedModel
    let apiName = "Grok AI"
    let baseURL = "https://api.x.ai/v1/chat/completions"
    
    if (apiPriority === "openai") {
      currentKey = openaiKey
      currentModel = openaiModel
      apiName = "OpenAI"
      if (useCustomURL && customBaseURL.trim()) {
        baseURL = customBaseURL.trim()
      } else {
        baseURL = "https://api.openai.com/v1/chat/completions"
      }
    } else if (apiPriority === "deepseek") {
      currentKey = deepseekKey
      currentModel = deepseekModel
      apiName = "DeepSeek"
      baseURL = "https://api.deepseek.com/chat/completions"
    } else if (apiPriority === "perplexity") {
      currentKey = perplexityKey
      currentModel = perplexityModel
      apiName = "Perplexity AI"
      baseURL = "https://api.perplexity.ai/chat/completions"
    }

    if (!currentKey.trim()) {
      toast.warning("Empty API Key", {
        description: `Please enter ${apiName} API key first`,
      })
      return
    }

    if (apiPriority === "openai" && useCustomURL && !customBaseURL.trim()) {
      toast.warning("Empty Base URL", {
        description: "Please enter a custom base URL or uncheck the custom URL option",
      })
      return
    }

    setIsLoading(true)

    try {
      const response = await fetch(baseURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${currentKey}`,
        },
        body: JSON.stringify({
          messages: [
            {
              role: "system",
              content: "You are a test assistant.",
            },
            {
              role: "user",
              content: "Testing. Just say hi and hello world and nothing else.",
            },
          ],
          model: currentModel,
          stream: false,
          temperature: 0,
        }),
      })

      if (response.ok) {
        const data = await response.json()
        toast.success("API Key Valid!", {
          description: data.choices?.[0]?.message?.content || JSON.stringify(data, null, 2),
        })
      } else {
        const errorData = await response.json().catch(() => ({}))
        
        const errorMessage = errorData.error?.message 
          ? `${errorData.error.message}\n\nFull Response: ${JSON.stringify(errorData, null, 2)}`
          : JSON.stringify(errorData, null, 2) || response.statusText
        
        toast.error(`API Test Failed (${response.status})`, {
          description: errorMessage,
          duration: 15000,
        })
      }
    } catch (error) {
      toast.error("Connection Error", {
        description: error instanceof Error ? error.message : "Unknown error",
        duration: 10000,
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="max-w-2xl" suppressHydrationWarning>
      <div className="space-y-6" suppressHydrationWarning>
        {/* API Priority Selection */}
        <div className="space-y-3">
          <h2 className="text-xl font-semibold">API Priority</h2>
          <p className="text-sm text-muted-foreground">
            Configure both APIs below, then select which one to use as priority! You can only choose one at a time.
          </p>
          <Select value={apiPriority} onValueChange={(value: "grok" | "openai" | "deepseek" | "perplexity") => setApiPriority(value)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select priority API" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="grok">Grok AI (xAI)</SelectItem>
              <SelectItem value="openai">OpenAI Compatible</SelectItem>
              <SelectItem value="deepseek">DeepSeek</SelectItem>
              <SelectItem value="perplexity">Perplexity AI</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Grok AI Setup */}
        <div className="space-y-4 p-4 border border-border rounded-lg">
            <div className="space-y-2">
              <h3 className="text-lg font-semibold">Grok AI Setup (by xAI)</h3>
              <p className="text-sm text-muted-foreground">
                Get your API key from{" "}
                <a
                  href="https://console.x.ai"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-foreground"
                >
                  console.x.ai
                </a>
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="grok-api-key" className="text-sm font-medium">
                  Grok API Key
                </label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs">
                    Your API key from xAI console. This key is used to authenticate requests to Grok models. Keep it secret!
                  </TooltipContent>
                </Tooltip>
              </div>
              <input
                id="grok-api-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Enter your Grok API key..."
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="grok-model" className="text-sm font-medium">
                  Grok Model
                </label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs">
                    Choose your Grok model. grok-3 is balanced, grok-3-mini is faster/cheaper, grok-4-fast supports web search.
                  </TooltipContent>
                </Tooltip>
              </div>
              <Select value={selectedModel} onValueChange={setSelectedModel}>
                <SelectTrigger id="grok-model" className="w-full">
                  <SelectValue placeholder="Select a model" />
                </SelectTrigger>
                <SelectContent>
                  {GROK_MODELS.map((model) => (
                    <SelectItem key={model.value} value={model.value}>
                      {model.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
        </div>

        {/* DeepSeek Setup */}
        <div className="space-y-4 p-4 border border-border rounded-lg">
            <div className="space-y-2">
              <h3 className="text-lg font-semibold">DeepSeek AI</h3>
              <p className="text-sm text-muted-foreground">
                Get your API key from{" "}
                <a
                  href="https://platform.deepseek.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-foreground"
                >
                  platform.deepseek.com
                </a>
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="deepseek-api-key" className="text-sm font-medium">
                  DeepSeek API Key
                </label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs">
                    Your DeepSeek API key. DeepSeek offers cost-effective AI models with strong coding and reasoning capabilities.
                  </TooltipContent>
                </Tooltip>
              </div>
              <input
                id="deepseek-api-key"
                type="password"
                value={deepseekKey}
                onChange={(e) => setDeepseekKey(e.target.value)}
                placeholder="Enter your DeepSeek API key..."
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="deepseek-model" className="text-sm font-medium">
                  DeepSeek Model
                </label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs">
                    deepseek-chat is great for conversations, deepseek-reasoner excels at complex reasoning tasks.
                  </TooltipContent>
                </Tooltip>
              </div>
              <Select value={deepseekModel} onValueChange={setDeepseekModel}>
                <SelectTrigger id="deepseek-model" className="w-full">
                  <SelectValue placeholder="Select a model" />
                </SelectTrigger>
                <SelectContent>
                  {DEEPSEEK_MODELS.map((model) => (
                    <SelectItem key={model.value} value={model.value}>
                      {model.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
        </div>

        {/* Perplexity AI Setup */}
        <div className="space-y-4 p-4 border border-border rounded-lg">
            <div className="space-y-2">
              <h3 className="text-lg font-semibold">Perplexity AI</h3>
              <p className="text-sm text-muted-foreground">
                Get your API key from{" "}
                <a
                  href="https://www.perplexity.ai/settings/api"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-foreground"
                >
                  perplexity.ai/account/api/
                </a>
              <p className="text-sm text-muted-foreground mt-2">Best for web search capabilities!</p>
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="perplexity-api-key" className="text-sm font-medium">
                  Perplexity API Key
                </label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs">
                    Your Perplexity API key. Perplexity specializes in real-time web search and up-to-date information retrieval.
                  </TooltipContent>
                </Tooltip>
              </div>
              <input
                id="perplexity-api-key"
                type="password"
                value={perplexityKey}
                onChange={(e) => setPerplexityKey(e.target.value)}
                placeholder="Enter your Perplexity API key..."
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="perplexity-model" className="text-sm font-medium">
                  Perplexity Model
                </label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs">
                    Sonar models are optimized for search. Pro versions offer better quality, Deep models provide in-depth analysis.
                  </TooltipContent>
                </Tooltip>
              </div>
              <Select value={perplexityModel} onValueChange={setPerplexityModel}>
                <SelectTrigger id="perplexity-model" className="w-full">
                  <SelectValue placeholder="Select a model" />
                </SelectTrigger>
                <SelectContent>
                  {PERPLEXITY_MODELS.map((model) => (
                    <SelectItem key={model.value} value={model.value}>
                      {model.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
        </div>

        {/* OpenAI Compatible Setup */}
        <div className="space-y-4 p-4 border border-border rounded-lg">
            <div className="space-y-2">
              <h3 className="text-lg font-semibold">OpenAI Compatible API</h3>
              <p className="text-sm text-muted-foreground">
                Works with OpenAI, ChatAnywhere, Perplexity, Deepseek and other compatible API :)
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="openai-api-key" className="text-sm font-medium">
                  API Key
                </label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs">
                    Your OpenAI-compatible API key. Works with OpenAI, ChatAnywhere, and other compatible providers.
                  </TooltipContent>
                </Tooltip>
              </div>
              <input
                id="openai-api-key"
                type="password"
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                placeholder="Enter your API key..."
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="openai-model" className="text-sm font-medium">
                  Model
                </label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs">
                    GPT-5.1/Pro for best quality, GPT-4o for balanced speed/quality, o-series for reasoning tasks.
                  </TooltipContent>
                </Tooltip>
              </div>
              <p className="text-sm text-muted-foreground mt-2 mb-2">
                Depending on the Model, the Cost and Performance May Vary! <br/>You should based on your needs to choose.
              </p>
              <Select value={openaiModel} onValueChange={setOpenaiModel}>
                <SelectTrigger id="openai-model" className="w-full">
                  <SelectValue placeholder="Select a model" />
                </SelectTrigger>
                <SelectContent>
                  {OPENAI_MODELS.map((model) => (
                    <SelectItem key={model.value} value={model.value}>
                      {model.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="custom-url"
                  checked={useCustomURL}
                  onChange={(e) => setUseCustomURL(e.target.checked)}
                  className="w-4 h-4 rounded border-input"
                />
                <label
                  htmlFor="custom-url"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  Use Custom Base URL
                </label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs">
                    Enable this to use alternative API endpoints like ChatAnywhere, local servers, or other OpenAI-compatible services.
                  </TooltipContent>
                </Tooltip>
              </div>

              {useCustomURL && (
                <div className="space-y-2 pl-6">
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="base-url" className="text-sm font-medium">
                      Base URL
                    </label>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Info className="h-3.5 w-3.5 text-blue-500 cursor-help" />
                      </TooltipTrigger>
                      <TooltipContent side="right" className="max-w-xs">
                        The full API endpoint URL. Must include the complete path (e.g., /v1/chat/completions).
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <input
                    id="base-url"
                    type="text"
                    value={customBaseURL}
                    onChange={(e) => setCustomBaseURL(e.target.value)}
                    placeholder="https://api.deepseek.com/v1/chat/completions"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                  <p className="text-xs text-muted-foreground">
                    Enter the full API endpoint URL (e.g., DeepSeek, ChatAnywhere)
                  </p>
                </div>
              )}
            </div>
        </div>

        <div className="text-xs text-muted-foreground">
          All API keys are stored locally in your browser, if you clear browser data, you will need to re-enter them!!
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleSave}
            className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2"
          >
            Save Settings
          </button>
          <button
            onClick={handleTest}
            disabled={isLoading}
            className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2"
          >
            {isLoading ? (
              <>
                <Spinner className="mr-2" />
                Testing...
              </>
            ) : (
              "Test API Key"
            )}
          </button>
          <button
            onClick={handleClear}
            disabled={!apiKey && !openaiKey && !deepseekKey && !perplexityKey}
            className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-input bg-background hover:bg-destructive hover:text-destructive-foreground h-10 px-4 py-2"
          >
            Clear All API Keys
          </button>
        </div>
      </div>
    </div>
  )
}
