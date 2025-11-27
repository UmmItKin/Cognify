import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Upload, FileText, Send, X } from "lucide-react"
import regexHelperPrompt from "@/prompts/regex-helper.md?raw"

interface ChatMessage {
  role: "user" | "assistant"
  content: string
}

export function RegexHelper() {
  const [file, setFile] = useState<File | null>(null)
  const [fileContent, setFileContent] = useState("")
  const [fileAnalysis, setFileAnalysis] = useState("")
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState("")
  const [isChatLoading, setIsChatLoading] = useState(false)
  const [requirement, setRequirement] = useState("")
  const [expectedValue, setExpectedValue] = useState("")
  const [urlInput, setUrlInput] = useState("")
  const [isFetchingUrl, setIsFetchingUrl] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (!selectedFile) return

    if (!selectedFile.name.endsWith('.html') && !selectedFile.name.endsWith('.htm')) {
      toast.error("Please upload an HTML file")
      return
    }

    setFile(selectedFile)
    setFileAnalysis("")
    setChatMessages([])

    try {
      const text = await selectedFile.text()
      setFileContent(text)
      toast.success(`File "${selectedFile.name}" loaded!`)
    } catch (error) {
      toast.error("Failed to read file")
    }
  }

  const removeFile = () => {
    setFile(null)
    setFileContent("")
    setFileAnalysis("")
    setChatMessages([])
    setRequirement("")
    setExpectedValue("")
    setUrlInput("")
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const fetchUrlContent = async () => {
    if (!urlInput.trim()) {
      toast.warning("Please enter a URL")
      return
    }

    if (!urlInput.startsWith("http://") && !urlInput.startsWith("https://")) {
      toast.error("Please enter a valid URL starting with http:// or https://")
      return
    }

    setIsFetchingUrl(true)

    try {
      const response = await fetch(urlInput)
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      const html = await response.text()
      setFileContent(html)
      setFile({ name: new URL(urlInput).hostname, size: html.length } as File)
      toast.success("URL content fetched!")
    } catch (error) {
      toast.error("Failed to fetch URL", {
        description: "CORS blocked. Please download the HTML file and upload it instead.",
      })
    } finally {
      setIsFetchingUrl(false)
    }
  }

  const getApiConfig = () => {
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

    return { apiKey, model, baseURL, apiName }
  }

  const analyzeFile = async () => {
    if (!fileContent) {
      toast.warning("Please upload a file first")
      return
    }

    const { apiKey, model, baseURL, apiName } = getApiConfig()

    if (!apiKey) {
      toast.error(`Please set your ${apiName} API key in Settings`)
      return
    }

    setIsAnalyzing(true)
    setFileAnalysis("")

    try {
      // Build context from user inputs
      const userContext = []
      if (requirement.trim()) {
        userContext.push(`User wants to match: ${requirement}`)
      }
      if (expectedValue.trim()) {
        userContext.push(`Expected result example: ${expectedValue}`)
      }
      const contextStr = userContext.length > 0 ? `\n\nUser's requirements:\n${userContext.join('\n')}` : ""

      const response = await fetch(baseURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          messages: [
            { 
              role: "system", 
              content: "You are an HTML analysis expert. Analyze the provided HTML file and describe its structure, main elements, data patterns, and potential regex extraction targets. Be concise but thorough. Respond in the same language as the user's content when possible." 
            },
            { 
              role: "user", 
              content: `Analyze this HTML file and tell me what data/patterns can be extracted:${contextStr}\n\n${fileContent.slice(0, 8000)}${fileContent.length > 8000 ? "\n\n[...truncated...]" : ""}` 
            },
          ],
          model,
          stream: false,
        }),
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const data = await response.json()
      const content = data.choices[0]?.message?.content || ""
      setFileAnalysis(content)
      
      // Generate initial chat message based on user's requirements
      let initialMessage = ""
      if (requirement.trim() || expectedValue.trim()) {
        // AI suggests regex based on user input
        const suggestionResponse = await fetch(baseURL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            messages: [
              { 
                role: "system", 
                content: `You are a regex expert. Based on the HTML analysis and user requirements, provide an initial regex suggestion. Be helpful and concise. Format your response nicely with the regex pattern highlighted.` 
              },
              { 
                role: "user", 
                content: `HTML Analysis:\n${content}\n\nUser wants to match: ${requirement || "not specified"}\nExpected value example: ${expectedValue || "not specified"}\n\nProvide an initial regex suggestion and ask if they want to refine it.` 
              },
            ],
            model,
            stream: false,
          }),
        })
        
        if (suggestionResponse.ok) {
          const suggestionData = await suggestionResponse.json()
          initialMessage = suggestionData.choices[0]?.message?.content || ""
        }
      }
      
      if (!initialMessage) {
        initialMessage = "I've analyzed your HTML file. What regex pattern would you like me to help you create? For example:\n\n• Extract all URLs\n• Find all class names\n• Get all image sources\n• Extract specific data patterns"
      }
      
      setChatMessages([{ role: "assistant", content: initialMessage }])
      
      toast.success("File analyzed!")
    } catch (error) {
      toast.error("Analysis failed", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsAnalyzing(false)
    }
  }

  const sendChatMessage = async () => {
    if (!chatInput.trim() || !fileContent) return

    const userMessage = chatInput.trim()
    setChatInput("")
    setChatMessages(prev => [...prev, { role: "user", content: userMessage }])

    const { apiKey, model, baseURL, apiName } = getApiConfig()

    if (!apiKey) {
      toast.error(`Please set your ${apiName} API key in Settings`)
      return
    }

    setIsChatLoading(true)

    try {
      const systemPrompt = `You are a regex expert helping users extract data from HTML files. 
      
The user has uploaded an HTML file with this structure:
${fileAnalysis}

Sample of the HTML content:
${fileContent.slice(0, 4000)}

Help the user create regex patterns to extract what they need. Always provide:
1. The regex pattern
2. A brief explanation
3. Example grep command if applicable

Be concise and practical.`

      const messages = [
        { role: "system", content: systemPrompt },
        ...chatMessages.map(m => ({ role: m.role, content: m.content })),
        { role: "user", content: userMessage }
      ]

      const response = await fetch(baseURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          messages,
          model,
          stream: false,
        }),
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const data = await response.json()
      const content = data.choices[0]?.message?.content || ""
      
      setChatMessages(prev => [...prev, { role: "assistant", content }])
      
      // Scroll to bottom
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
      }, 100)
    } catch (error) {
      toast.error("Failed to get response", {
        description: error instanceof Error ? error.message : "Unknown error",
      })
    } finally {
      setIsChatLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      sendChatMessage()
    }
  }

  return (
    <div className="flex gap-4 h-full overflow-hidden" suppressHydrationWarning>
      {/* Left Panel - File Upload & Analysis */}
      <div className="w-1/2 flex flex-col gap-4 min-w-0 overflow-y-auto">
        <div className="space-y-2">
          <label className="text-sm font-medium">Upload HTML File</label>
          
          {!file ? (
            <div 
              className="border-2 border-dashed border-input rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-10 h-10 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm text-muted-foreground mb-1">Click to upload HTML file</p>
              <p className="text-xs text-muted-foreground">or drag and drop</p>
              <Input
                ref={fileInputRef}
                type="file"
                accept=".html,.htm"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          ) : (
            <div className="border border-input rounded-lg p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-8 h-8 text-primary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {(file.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>
                <Button variant="ghost" size="icon" className="shrink-0" onClick={removeFile}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* URL Input (Optional) */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Source URL (Optional - for reference)</label>
          <div className="flex gap-2">
            <Input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/page.html"
              disabled={isFetchingUrl || isAnalyzing || !!fileAnalysis}
              className="flex-1 min-w-0"
            />
            <Button 
              onClick={fetchUrlContent}
              disabled={isFetchingUrl || !urlInput.trim() || !!fileAnalysis}
              variant="outline"
              className="shrink-0"
            >
              {isFetchingUrl ? <Spinner className="w-4 h-4" /> : "Fetch"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Enter the source URL for context. Click Fetch to load HTML directly (may be blocked by CORS)</p>
        </div>

        {/* What do you want to match? */}
        <div className="space-y-2">
          <label className="text-sm font-medium">What do you want to match?</label>
          <textarea
            value={requirement}
            onChange={(e) => setRequirement(e.target.value)}
            placeholder='Example: "Find all class attributes" or "Extract all URLs"'
            className="w-full h-24 p-3 rounded-md border border-input bg-background text-sm resize-none focus:outline-none focus:border-primary"
            disabled={isAnalyzing || !!fileAnalysis}
          />
        </div>

        {/* Expected value */}
        <div className="space-y-2">
          <label className="text-sm font-medium">What is the expected result value? (Enter a sample output, e.g. 123456)</label>
          <Input
            value={expectedValue}
            onChange={(e) => setExpectedValue(e.target.value)}
            placeholder="e.g. 123456, https://example.com, Image, etc."
            disabled={isAnalyzing || !!fileAnalysis}
          />
        </div>

        {/* Analyze Button */}
        {file && !fileAnalysis && (
          <Button 
            onClick={analyzeFile} 
            disabled={isAnalyzing}
            className="w-full"
          >
            {isAnalyzing ? (
              <>
                <Spinner className="mr-2" />
                Analyzing...
              </>
            ) : (
              "Analyze File"
            )}
          </Button>
        )}

        {/* File Analysis Result */}
        {fileAnalysis && (
          <div className="flex-1 overflow-auto space-y-2">
            <label className="text-sm font-medium">File Analysis</label>
            <div className="p-4 rounded-lg border border-input bg-muted/30 text-sm whitespace-pre-wrap overflow-auto max-h-[300px]">
              {fileAnalysis}
            </div>
          </div>
        )}
      </div>

      {/* Right Panel - Chat */}
      <div className="w-1/2 flex flex-col border border-input rounded-lg overflow-hidden">
        <div className="p-3 border-b border-input bg-muted/30">
          <h3 className="text-sm font-medium">Regex Assistant</h3>
          <p className="text-xs text-muted-foreground">Tell me what you want to extract</p>
        </div>

        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
          {chatMessages.length === 0 ? (
            <div className="text-center text-sm text-muted-foreground py-8">
              Upload and analyze an HTML file to start chatting
            </div>
          ) : (
            chatMessages.map((msg, i) => (
              <div
                key={i}
                className={`p-3 rounded-lg text-sm ${
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground ml-4"
                    : "bg-muted mr-4"
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{msg.content}</p>
              </div>
            ))
          )}
          {isChatLoading && (
            <div className="bg-muted mr-4 p-3 rounded-lg">
              <Spinner className="w-4 h-4" />
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Chat Input */}
        <div className="p-3 border-t border-input shrink-0">
          <div className="flex gap-2">
            <Input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about regex..."
              disabled={!fileAnalysis || isChatLoading}
              className="flex-1 min-w-0"
            />
            <Button 
              size="icon" 
              className="shrink-0"
              onClick={sendChatMessage}
              disabled={!fileAnalysis || !chatInput.trim() || isChatLoading}
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
