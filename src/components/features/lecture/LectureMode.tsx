import { useEffect, useRef } from "react"
import { useGeminiLive } from "@/hooks/use-gemini-live"
import { Visualizer } from "./Visualizer"
import { Role } from "@/lib/lecture-types"
import { Icon } from "@iconify/react"

export function LectureMode() {
  const { connect, disconnect, status, messages, inputAnalyser } =
    useGeminiLive()
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] bg-zinc-950 text-zinc-50 font-sans selection:bg-zinc-800 rounded-xl overflow-hidden border border-zinc-800">
      {/* Header */}
      <header className="flex-none h-14 border-b border-zinc-800 flex items-center justify-between px-6 bg-zinc-950/50 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="bg-zinc-50 text-zinc-950 p-1.5 rounded-md">
            <Icon icon="lucide:sparkles" className="size-[18px]" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight">
              Lecture Mode
            </h1>
          </div>
        </div>
        <div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors ${
              status.isConnected
                ? "border-green-900 bg-green-950/30 text-green-400"
                : status.isConnecting
                  ? "border-yellow-900 bg-yellow-950/30 text-yellow-400"
                  : "border-zinc-800 bg-zinc-900 text-zinc-400"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${status.isConnected ? "bg-green-400 animate-pulse" : status.isConnecting ? "bg-yellow-400 animate-pulse" : "bg-zinc-500"}`}
            ></span>
            {status.isConnected
              ? "Live Session"
              : status.isConnecting
                ? "Connecting..."
                : "Disconnected"}
          </span>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Visualizer Panel */}
        <div className="flex-none h-48 sm:h-64 flex flex-col items-center justify-center border-b border-zinc-900 relative bg-zinc-900/10">
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-zinc-950/20 pointer-events-none"></div>

          <Visualizer analyser={inputAnalyser} isActive={status.isConnected} />

          <div className="absolute bottom-4 text-xs font-medium text-zinc-500 uppercase tracking-widest">
            {status.isConnected ? "Microphone Active" : "Ready to Start"}
          </div>
        </div>

        {/* Chat List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-zinc-500 space-y-4 opacity-50">
              <div className="p-4 rounded-full bg-zinc-900 border border-zinc-800">
                <Icon icon="lucide:sparkles" className="size-[18px]" />
              </div>
              <div className="text-center space-y-1">
                <p className="text-sm font-medium text-zinc-400">
                  No messages yet
                </p>
                <p className="text-xs">
                  Start the session to begin the lecture.
                </p>
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === Role.USER
            const isSystem = msg.role === Role.SYSTEM

            if (isSystem) {
              return (
                <div key={msg.id} className="flex justify-center my-4">
                  <span className="text-[10px] font-medium text-zinc-500 bg-zinc-900/50 border border-zinc-800/50 px-3 py-1 rounded-full uppercase tracking-wider">
                    {msg.text}
                  </span>
                </div>
              )
            }

            return (
              <div
                key={msg.id}
                className={`flex w-full gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="flex-none w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-400 mt-1">
                    <Icon icon="lucide:bot" className="size-[14px]" />
                  </div>
                )}

                <div
                  className={`flex flex-col max-w-[85%] ${isUser ? "items-end" : "items-start"}`}
                >
                  <span className="text-[10px] font-medium text-zinc-500 mb-1.5 ml-1 uppercase tracking-wider">
                    {isUser ? "You" : "Professor"}
                  </span>
                  <div
                    className={`rounded-xl px-5 py-3 text-sm leading-relaxed shadow-sm ${
                      isUser
                        ? "bg-zinc-50 text-zinc-900 rounded-tr-sm"
                        : "bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-tl-sm"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>

                {isUser && (
                  <div className="flex-none w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-900 mt-1">
                    <Icon icon="lucide:user" className="size-[14px]" />
                  </div>
                )}
              </div>
            )
          })}
          <div ref={chatEndRef} />
        </div>
      </div>

      {/* Footer Controls */}
      <div className="flex-none p-4 sm:p-6 border-t border-zinc-800 bg-zinc-950/80 backdrop-blur-sm">
        <div className="flex justify-center">
          {!status.isConnected ? (
            <button
              onClick={connect}
              disabled={status.isConnecting}
              className="group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 bg-zinc-50 text-zinc-900 hover:bg-zinc-200 h-11 px-8 shadow-lg shadow-zinc-900/20"
            >
              <Icon icon="lucide:mic" className="size-4" />
              {status.isConnecting ? "Connecting..." : "Start Session"}
            </button>
          ) : (
            <button
              onClick={disconnect}
              className="group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors border border-red-500/20 bg-red-500/10 text-red-500 hover:bg-red-500/20 h-11 px-8"
            >
              <Icon icon="lucide:square" className="size-4" />
              End Session
            </button>
          )}
        </div>
      </div>

      {/* Error Toast */}
      {status.error && (
        <div className="fixed top-20 left-1/2 transform -translate-x-1/2 bg-red-950 text-red-200 border border-red-900 px-4 py-3 rounded-lg shadow-2xl text-sm z-50 flex items-center gap-3">
          <Icon icon="lucide:alert-circle" className="size-4" />
          {status.error}
        </div>
      )}
    </div>
  )
}
