import { useState } from "react"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import translateZhEnPrompt from "@/prompts/translate-zh-en.md?raw"
import translateEnZhPrompt from "@/prompts/translate-en-zh.md?raw"
import { AuthProvider } from "@/hooks/use-auth"

type TranslateDirection = "zh-en" | "en-zh"

function TranslateInterfaceContent() {
  const [inputText, setInputText] = useState("")
  const [outputText, setOutputText] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [direction, setDirection] = useState<TranslateDirection>("zh-en")

  const inputWordCount = inputText.trim() ? inputText.trim().split(/\s+/).length : 0
  const outputWordCount = outputText.trim() ? outputText.trim().split(/\s+/).length : 0

  const handleTranslate = async () => {
    if (!inputText.trim()) {
      toast.warning(direction === "zh-en" ? "Please enter Chinese text" : "Please enter English text")
      return
    }

    // Validate input based on direction
    if (direction === "zh-en" && !/[\u4e00-\u9fff]/u.test(inputText)) {
      toast.error("Please enter Chinese text for translation")
      return
    }
    
    if (direction === "en-zh" && /[\u4e00-\u9fff]/u.test(inputText) && !/[a-zA-Z]/u.test(inputText)) {
      toast.error("Please enter English text for translation")
      return
    }

    const translatePrompt = direction === "zh-en" ? translateZhEnPrompt : translateEnZhPrompt

    const apiPriority = (localStorage.getItem("api-priority") || "grok") as "grok" | "openai" | "deepseek"
    
    let apiKey: string | null
    let model: string
    let baseURL: string
    let apiName: string
    
    if (apiPriority === "deepseek") {
      apiKey = localStorage.getItem("deepseek-api-key")
      model = localStorage.getItem("deepseek-model") || "deepseek-chat"
      apiName = "DeepSeek"
      baseURL = "https://api.deepseek.com/chat/completions"
    } else if (apiPriority === "openai") {
      apiKey = localStorage.getItem("openai-api-key")
      model = localStorage.getItem("openai-model") || "gpt-4o-mini"
      apiName = "OpenAI"
      const useCustomURL = localStorage.getItem("use-custom-url") === "true"
      const customBaseURL = localStorage.getItem("openai-base-url")
      baseURL = (useCustomURL && customBaseURL) ? customBaseURL : "https://api.openai.com/v1/chat/completions"
    } else {
      apiKey = localStorage.getItem("grok-api-key")
      model = localStorage.getItem("grok-model") || "grok-3-mini"
      apiName = "Grok"
      baseURL = "https://api.x.ai/v1/chat/completions"
    }

    if (!apiKey) {
      toast.error(`Please set your ${apiName} API key in Settings`)
      return
    }

    setIsLoading(true)
    setOutputText("")

    try {
      const response = await fetch(baseURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          messages: [
            { role: "system", content: translatePrompt },
            { role: "user", content: inputText },
          ],
          model,
          stream: false,
        }),
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const data = await response.json()
      const result = data.choices[0]?.message?.content || ""
      setOutputText(result)

      toast.success("Translation completed!")
    } catch (error) {
      toast.error("Translation failed", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
      setOutputText("")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-6" suppressHydrationWarning>
      {/* Direction Selector */}
      <div className="space-y-2">
        <label className="text-sm font-medium">Translation Direction</label>
        <Select value={direction} onValueChange={(value: TranslateDirection) => {
          setDirection(value)
          setInputText("")
          setOutputText("")
        }}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select direction" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="zh-en">Chinese → English (中文 → English)</SelectItem>
            <SelectItem value="en-zh">English → Chinese (English → 繁體中文)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium">
            {direction === "zh-en" ? "Chinese Text" : "English Text"}
          </label>
          <span className="text-xs text-muted-foreground">{inputWordCount} words</span>
        </div>
        <textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={direction === "zh-en" ? "輸入中文文字..." : "Enter English text..."}
          className="w-full h-48 p-4 rounded-md border border-input bg-background text-sm resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          disabled={isLoading}
        />
      </div>

      <Button 
        onClick={handleTranslate} 
        disabled={isLoading || !inputText.trim()}
        className="w-full"
      >
        {isLoading ? (
          <>
            <Spinner className="mr-2" />
            Translating...
          </>
        ) : (
          direction === "zh-en" ? "Translate to English" : "Translate to Chinese"
        )}
      </Button>

      {outputText && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium">
              {direction === "zh-en" ? "English Translation" : "繁體中文翻譯"}
            </label>
            <span className="text-xs text-muted-foreground">{outputWordCount} words</span>
          </div>
          <div className="relative">
            <textarea
              value={outputText}
              readOnly
              className="w-full h-48 p-4 rounded-md border border-input bg-muted/50 text-sm resize-none focus-visible:outline-none"
            />
            <Button
              onClick={() => {
                navigator.clipboard.writeText(outputText)
                toast.success("Copied!")
              }}
              variant="outline"
              size="sm"
              className="absolute top-2 right-2"
            >
              Copy
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export function TranslateInterface() {
  return (
    <AuthProvider>
      <TranslateInterfaceContent />
    </AuthProvider>
  )
}
