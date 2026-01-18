import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Upload, FileText, Send, X, Download, Copy, FileCode } from "lucide-react"
import regexAnalysisPrompt from "@/prompts/regex/analysis.md?raw"
import regexExtractionPrompt from "@/prompts/regex/extraction.md?raw"
import regexScriptPrompt from "@/prompts/regex/script.md?raw"
import regexChatPrompt from "@/prompts/regex/chat.md?raw"
import aiPromptTemplate from "@/prompts/regex/ai-prompt-template.md?raw"
import reportTemplate from "@/prompts/regex/report-template.md?raw"
import { AuthProvider } from "@/hooks/use-auth"

interface ChatMessage {
  role: "user" | "assistant"
  content: string
}

function RegexHelperContent() {
  const [file, setFile] = useState<File | null>(null)
  const [fileContent, setFileContent] = useState("")
  const [fileAnalysis, setFileAnalysis] = useState("")
  const [extractionAnalysis, setExtractionAnalysis] = useState("")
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
    setExtractionAnalysis("")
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
      // Use our backend API to fetch the URL (bypasses CORS)
      const response = await fetch('/api/fetch-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || `HTTP error! status: ${response.status}`)
      }

      setFileContent(data.html)
      setFile({ name: new URL(urlInput).hostname, size: data.html.length } as File)
      toast.success("URL content fetched!")
    } catch (error) {
      toast.error("Failed to fetch URL", {
        description: error instanceof Error ? error.message : "Unknown error",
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
    setExtractionAnalysis("")

    try {
      // Build context from user inputs
      const userContext = []
      if (urlInput.trim()) {
        userContext.push(`Source URL: ${urlInput}`)
      }
      if (requirement.trim()) {
        userContext.push(`Task: ${requirement}`)
      }
      if (expectedValue.trim()) {
        userContext.push(`Expected output format: ${expectedValue}`)
      }
      const contextStr = userContext.length > 0 ? `\n\nUser's requirements:\n${userContext.join('\n')}` : ""

      // Step 1: Table Structure Analysis
      toast.info("Step 1/2: Analyzing table structure...")
      
      const analysisResponse = await fetch(baseURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          messages: [
            { 
              role: "system", 
              content: regexAnalysisPrompt
            },
            { 
              role: "user", 
              content: `Analyze the HTML table structure:${contextStr}\n\n${fileContent.slice(0, 8000)}${fileContent.length > 8000 ? "\n\n[...truncated...]" : ""}` 
            },
          ],
          model,
          stream: false,
        }),
      })

      if (!analysisResponse.ok) {
        throw new Error(`HTTP error! status: ${analysisResponse.status}`)
      }

      const analysisData = await analysisResponse.json()
      const tableAnalysis = analysisData.choices[0]?.message?.content || ""
      setFileAnalysis(tableAnalysis)

      // Step 2: Generate Extraction Commands
      toast.info("Step 2/2: Generating extraction commands...")
      
      const extractionResponse = await fetch(baseURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          messages: [
            { 
              role: "system", 
              content: regexExtractionPrompt
            },
            { 
              role: "user", 
              content: `Based on this table analysis, generate the extraction commands:\n\n${tableAnalysis}\n\nOriginal HTML sample:\n${fileContent.slice(0, 4000)}${fileContent.length > 4000 ? "\n\n[...truncated...]" : ""}` 
            },
          ],
          model,
          stream: false,
        }),
      })

      if (!extractionResponse.ok) {
        throw new Error(`HTTP error! status: ${extractionResponse.status}`)
      }

      const extractionData = await extractionResponse.json()
      const extractionCommands = extractionData.choices[0]?.message?.content || ""
      setExtractionAnalysis(extractionCommands)

      setChatMessages([])
      toast.success("Analysis complete!")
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
      const systemPrompt = `${regexChatPrompt}

## Table Structure Analysis:
${fileAnalysis}

## Extraction Commands:
${extractionAnalysis}

Source URL: ${urlInput || "not provided"}

Sample of the HTML content:
${fileContent.slice(0, 4000)}`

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

  const generateAIPrompt = () => {
    const htmlContent = fileContent.slice(0, 3000) + (fileContent.length > 3000 ? "\n... (truncated)" : "")
    
    return aiPromptTemplate
      .replace("{{URL}}", urlInput || "Not provided")
      .replace("{{FILE}}", file?.name || "Not provided")
      .replace("{{REQUIREMENT}}", requirement || "Not specified")
      .replace("{{EXPECTED_VALUE}}", expectedValue || "Not specified")
      .replace("{{ANALYSIS}}", `## Table Structure Analysis\n${fileAnalysis}\n\n## Extraction Commands\n${extractionAnalysis}`)
      .replace("{{HTML_CONTENT}}", htmlContent)
  }

  const copyPromptToClipboard = () => {
    const prompt = generateAIPrompt()
    navigator.clipboard.writeText(prompt)
    toast.success("AI Prompt copied to clipboard!")
  }

  const downloadAnalysisAsText = () => {
    const aiPrompt = generateAIPrompt()
    
    const content = reportTemplate
      .replace("{{DATE}}", new Date().toLocaleString())
      .replace("{{URL}}", urlInput || "Not provided")
      .replace("{{FILE}}", file?.name || "Not provided")
      .replace("{{REQUIREMENT}}", requirement || "Not specified")
      .replace("{{EXPECTED_VALUE}}", expectedValue || "Not specified")
      .replace("{{ANALYSIS}}", `## Table Structure Analysis\n${fileAnalysis}\n\n## Extraction Commands\n${extractionAnalysis}`)
      .replace("{{AI_PROMPT}}", aiPrompt)

    const blob = new Blob([content], { type: "text/markdown" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `analysis-${file?.name || "report"}-${Date.now()}.md`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success("Analysis report downloaded!")
  }

  return (
    <div className="flex flex-col lg:flex-row gap-4 h-full overflow-hidden" suppressHydrationWarning>
      {/* Left Panel - File Upload & Analysis */}
      <div className="w-full lg:w-1/2 flex flex-col gap-4 min-w-0 overflow-y-auto">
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

        {/* URL Input */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Source URL</label>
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
              disabled={isFetchingUrl || !urlInput.trim() || !!fileAnalysis || !!file}
              variant="outline"
              className="shrink-0"
            >
              {isFetchingUrl ? <Spinner className="w-4 h-4" /> : "Fetch"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Enter the URL and click Fetch to load HTML directly from the website</p>
        </div>

        {/* Task Description / CSV Format */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Task Description / CSV Format</label>
          <textarea
            value={requirement}
            onChange={(e) => setRequirement(e.target.value)}
            placeholder={`Example task:
Extract data from HTML table and output as CSV

CSV Format: Full Name; Department; Email
Separator: semicolon (;)

Question: How many unique email records are there?`}
            className="w-full h-32 p-3 rounded-md border border-input bg-background text-sm resize-none focus:outline-none focus:border-primary"
            disabled={isAnalyzing || !!fileAnalysis}
          />
        </div>

        {/* Expected value */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Sample Output (Optional)</label>
          <textarea
            value={expectedValue}
            onChange={(e) => setExpectedValue(e.target.value)}
            placeholder={`Example CSV output:\nJohn Doe; IT Department; john@example.com\nJane Smith; HR Department; jane@example.com\nBob Wilson; Finance; bob.wilson@example.com`}
            className="w-full h-24 p-3 rounded-md border border-input bg-background text-sm resize-none focus:outline-none focus:border-primary"
            disabled={isAnalyzing || !!fileAnalysis}
          />
          <p className="text-xs text-muted-foreground">Paste example lines from the expected output to help AI understand the format</p>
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
          <div className="flex-1 overflow-auto space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">File Analysis</label>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={copyPromptToClipboard}
                  className="h-7 text-xs"
                >
                  <Copy className="w-3 h-3 mr-1" />
                  Copy AI Prompt
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={downloadAnalysisAsText}
                  className="h-7 text-xs"
                >
                  <Download className="w-3 h-3 mr-1" />
                  Download Report
                </Button>
              </div>
            </div>
            
            {/* Table Structure Analysis */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Step 1: Table Structure</label>
              <div className="p-3 rounded-lg border border-input bg-muted/30 text-sm whitespace-pre-wrap overflow-auto max-h-[200px]">
                {fileAnalysis}
              </div>
            </div>
            
            {/* Extraction Commands */}
            {extractionAnalysis && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Step 2: Extraction Commands</label>
                <div className="p-3 rounded-lg border border-input bg-muted/30 text-sm whitespace-pre-wrap overflow-auto max-h-[200px]">
                  {extractionAnalysis}
                </div>
              </div>
            )}
            
            <p className="text-xs text-muted-foreground">
              Use "Copy AI Prompt" to get a ready-to-use prompt for Claude, ChatGPT, or other AI assistants.
            </p>
          </div>
        )}
      </div>

      {/* Right Panel - Chat */}
      <div className="w-full lg:w-1/2 flex flex-col border border-input rounded-lg overflow-hidden">
        <div className="p-3 border-b border-input bg-muted/30">
          <h3 className="text-sm font-medium">Script Assistant</h3>
          <p className="text-xs text-muted-foreground">Ask anything about your task</p>
        </div>

        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
          {chatMessages.length === 0 ? (
            <div className="text-center text-sm text-muted-foreground py-8">
              Fetch a URL or upload an HTML file, then click Analyze to start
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
            <textarea
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask for script modifications, paste HTML samples, or request help..."
              disabled={!fileAnalysis || isChatLoading}
              className="flex-1 min-w-0 min-h-[60px] max-h-[150px] p-3 rounded-md border border-input bg-background text-sm resize-none focus:outline-none focus:border-primary"
              rows={2}
            />
            <Button 
              size="icon" 
              className="shrink-0 self-end"
              onClick={sendChatMessage}
              disabled={!fileAnalysis || !chatInput.trim() || isChatLoading}
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-1">Press Shift+Enter for new line, Enter to send</p>
        </div>
      </div>
    </div>
  )
}

export function RegexHelper() {
  return (
    <AuthProvider>
      <RegexHelperContent />
    </AuthProvider>
  )
}