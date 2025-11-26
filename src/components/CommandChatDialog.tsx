import { useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { SendIcon } from "lucide-react"

interface ChatMessage {
  role: "user" | "assistant"
  content: string
}

interface CommandChatDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  command: string
  description: string
}

export function CommandChatDialog({
  open,
  onOpenChange,
  command,
  description,
}: CommandChatDialogProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      const storageKey = `command-chat-${command}`
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        setMessages(JSON.parse(saved))
      } else {
        setMessages([
          {
            role: "assistant",
            content: `I can help you learn more about the \`${command}\` command. ${description}\n\nWhat would you like to know?`,
          },
        ])
      }
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [open, command, description])

  useEffect(() => {
    if (messages.length > 0 && command) {
      const storageKey = `command-chat-${command}`
      localStorage.setItem(storageKey, JSON.stringify(messages))
    }
  }, [messages, command])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  const handleSend = async () => {
    if (!input.trim() || isLoading) return

    const userMessage = input.trim()
    setInput("")
    setMessages((prev) => [...prev, { role: "user", content: userMessage }])
    setIsLoading(true)

    try {
      const apiPriority = (localStorage.getItem("api-priority") || "grok") as "grok" | "openai" | "deepseek"
      
      let apiKey: string | null
      let model: string
      let baseURL: string
      
      if (apiPriority === "deepseek") {
        apiKey = localStorage.getItem("deepseek-api-key")
        model = localStorage.getItem("deepseek-model") || "deepseek-chat"
        baseURL = "https://api.deepseek.com/chat/completions"
      } else if (apiPriority === "openai") {
        apiKey = localStorage.getItem("openai-api-key")
        model = localStorage.getItem("openai-model") || "gpt-4o-mini"
        const useCustomURL = localStorage.getItem("use-custom-url") === "true"
        const customBaseURL = localStorage.getItem("openai-base-url")
        baseURL = (useCustomURL && customBaseURL) ? customBaseURL : "https://api.openai.com/v1/chat/completions"
      } else {
        apiKey = localStorage.getItem("grok-api-key")
        model = localStorage.getItem("grok-model") || "grok-3-mini"
        baseURL = "https://api.x.ai/v1/chat/completions"
      }

      if (!apiKey) {
        throw new Error("API key not configured")
      }

      const systemPrompt = `You are a helpful Linux command expert. The user is asking about the "${command}" command.
Context: ${description}

Provide clear, concise answers about this command. Include examples when helpful. Use markdown formatting for code blocks.`

      const response = await fetch(baseURL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          messages: [
            { role: "system", content: systemPrompt },
            ...messages.map((m) => ({ role: m.role, content: m.content })),
            { role: "user", content: userMessage },
          ],
          model,
          stream: false,
        }),
      })

      if (!response.ok) {
        throw new Error(`HTTP error: ${response.status}`)
      }

      const data = await response.json()
      const assistantMessage = data.choices[0]?.message?.content || "Sorry, I couldn't generate a response."

      setMessages((prev) => [...prev, { role: "assistant", content: assistantMessage }])
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Error: ${error instanceof Error ? error.message : "Failed to get response"}`,
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  const handleClearChat = () => {
    const storageKey = `command-chat-${command}`
    localStorage.removeItem(storageKey)
    setMessages([
      {
        role: "assistant",
        content: `I can help you learn more about the \`${command}\` command. ${description}\n\nWhat would you like to know?`,
      },
    ])
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl h-[80vh] flex flex-col p-0">
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle className="flex items-center gap-2">
            <code className="text-primary bg-primary/10 px-2 py-1 rounded text-sm">
              {command}
            </code>
            <span className="text-muted-foreground font-normal text-sm">Chat</span>
          </DialogTitle>
        </DialogHeader>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-lg px-4 py-2 ${
                  message.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted"
                }`}
              >
                <p className="text-sm whitespace-pre-wrap">{message.content}</p>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-lg px-4 py-2">
                <Spinner className="size-4" />
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="border-t px-6 py-4">
          <div className="flex gap-2">
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !isLoading) {
                  e.preventDefault()
                  handleSend()
                }
              }}
              placeholder="Ask anything..."
              disabled={isLoading}
              className="flex-1"
            />
            <Button onClick={handleSend} disabled={isLoading || !input.trim()} size="icon">
              <SendIcon className="size-4" />
            </Button>
          </div>
          <div className="flex justify-end mt-2">
            <Button variant="ghost" size="sm" onClick={handleClearChat} className="text-xs text-muted-foreground">
              Clear chat
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}