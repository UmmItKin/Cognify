import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import apa7Prompt from "@/prompts/apa7-reference.md?raw"

type WebSearchProvider = "grok" | "perplexity"

interface ReferenceDetails {
  author: string
  date: string
  title: string
  siteName: string
  url: string
  accessDate: string
}

interface ApaResult {
  reference: string
  details: ReferenceDetails
  type: string
}

export function ApaReferenceGenerator() {
  const [url, setUrl] = useState("")
  const [result, setResult] = useState<ApaResult | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [provider, setProvider] = useState<WebSearchProvider>("grok")

  // Load saved provider preference
  useEffect(() => {
    const saved = localStorage.getItem("apa-search-provider") as WebSearchProvider
    if (saved && (saved === "grok" || saved === "perplexity")) {
      setProvider(saved)
    }
  }, [])

  // Save provider preference when changed
  const handleProviderChange = (value: WebSearchProvider) => {
    setProvider(value)
    localStorage.setItem("apa-search-provider", value)
  }

  const handleGenerate = async () => {
    if (!url.trim()) {
      toast.warning("Please enter a URL")
      return
    }

    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      toast.error("Please enter a valid URL starting with http:// or https://")
      return
    }

    // Get API key based on selected provider
    const apiKey = provider === "grok" 
      ? localStorage.getItem("grok-api-key")
      : localStorage.getItem("perplexity-api-key")

    if (!apiKey) {
      toast.error(`Please set your ${provider === "grok" ? "Grok" : "Perplexity"} API key in Settings`)
      return
    }

    setIsLoading(true)
    setResult(null)

    try {
      let response: Response
      
      if (provider === "grok") {
        // Grok API with web search
        response = await fetch("https://api.x.ai/v1/responses", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: "grok-4-fast",
            instructions: apa7Prompt,
            input: `Generate APA 7th reference for this URL: ${url}`,
            tools: [{ type: "web_search" }],
          }),
        })
      } else {
        // Perplexity API with web search
        const perplexityModel = localStorage.getItem("perplexity-model") || "sonar"
        response = await fetch("https://api.perplexity.ai/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: perplexityModel,
            messages: [
              { role: "system", content: apa7Prompt },
              { role: "user", content: `Generate APA 7th reference for this URL: ${url}` }
            ],
          }),
        })
      }

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error(errData.error?.message || `HTTP error! status: ${response.status}`)
      }

      const data = await response.json()
      
      let content = ""
      
      if (provider === "grok") {
        // Parse Grok response
        if (data.output_text) {
          content = data.output_text
        } else if (data.output && Array.isArray(data.output)) {
          const msgOutput = data.output.find((o: any) => o.type === "message")
          if (msgOutput?.content) {
            const textContent = msgOutput.content.find((c: any) => c.type === "output_text" || c.type === "text")
            content = textContent?.text || ""
          }
        }
      } else {
        // Parse Perplexity response (OpenAI-compatible format)
        content = data.choices?.[0]?.message?.content || ""
      }
      
      if (!content) {
        throw new Error("No content in AI response")
      }
      
      let jsonString = content.trim()
      const jsonMatch = jsonString.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/)
      if (jsonMatch) {
        jsonString = jsonMatch[1]
      } else {
        const rawJsonMatch = jsonString.match(/\{[\s\S]*\}/)
        if (rawJsonMatch) {
          jsonString = rawJsonMatch[0]
        }
      }
      
      try {
        const parsed = JSON.parse(jsonString.trim())
        setResult(parsed)
        toast.success("Reference generated!")
      } catch (parseError) {
        throw new Error("Failed to parse AI response")
      }
    } catch (error) {
      toast.error("Generation failed", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !isLoading) {
      handleGenerate()
    }
  }

  const copyReference = () => {
    if (result?.reference) {
      const plainText = result.reference.replace(/\*/g, "")
      navigator.clipboard.writeText(plainText)
      toast.success("Reference copied!")
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-8 px-4">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold text-primary">APA 7th Reference Generator</h1>
        <p className="text-muted-foreground">Enter a URL to generate an APA 7th edition reference</p>
      </div>

      {/* Web Search Provider Selection */}
      <div className="w-full max-w-2xl">
        <div className="flex items-center gap-3 justify-center">
          <span className="text-sm text-muted-foreground">Web Search Provider:</span>
          <Select value={provider} onValueChange={handleProviderChange}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="grok">Grok-4-fast (xAI)</SelectItem>
              <SelectItem value="perplexity">Perplexity AI</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="w-full max-w-2xl">
        <div className="flex gap-2">
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Enter URL (e.g., https://example.com/article)"
            className="flex-1 h-12 text-base"
            disabled={isLoading}
          />
          <Button 
            onClick={handleGenerate}
            disabled={isLoading || !url.trim()}
            className="h-12 px-6"
          >
            {isLoading ? <Spinner className="size-5" /> : "Generate"}
          </Button>
        </div>
      </div>

      {result && (
        <div className="w-full max-w-2xl space-y-4">
          {/* Main Reference */}
          <div className="p-6 rounded-lg border border-border bg-card overflow-hidden">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-medium text-muted-foreground mb-2">APA 7th Reference</h3>
                <p 
                  className="text-base leading-relaxed break-words"
                  dangerouslySetInnerHTML={{ 
                    __html: result.reference
                      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
                  }}
                />
              </div>
              <Button onClick={copyReference} variant="outline" size="sm" className="shrink-0">
                Copy
              </Button>
            </div>
          </div>

          {/* Details */}
          <div className="p-4 rounded-lg border border-border bg-muted/30">
            <h3 className="text-sm font-medium text-muted-foreground mb-3">Reference Details</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-muted-foreground">Type:</span>
                <span className="ml-2 capitalize">{result.type}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Author:</span>
                <span className="ml-2">{result.details.author || "N/A"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Date:</span>
                <span className="ml-2">{result.details.date || "N/A"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Site:</span>
                <span className="ml-2">{result.details.siteName || "N/A"}</span>
              </div>
              <div className="col-span-2">
                <span className="text-muted-foreground">Title:</span>
                <span className="ml-2">{result.details.title || "N/A"}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
