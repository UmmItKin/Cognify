import { useState, useRef, useCallback, useEffect } from "react"
import { GoogleGenAI, type LiveServerMessage, Modality } from "@google/genai"
import type { ChatMessage, LiveStatus } from "@/lib/lecture-types"
import { Role } from "@/lib/lecture-types"
import {
  createPcmBlob,
  decodeAudioData,
  base64ToUint8Array,
  resampleTo16k,
} from "@/lib/audio-utils"
import { getGeminiKey } from "@/lib/api/settings"

// Constants
const MODEL_NAME = "gemini-2.5-flash-native-audio-preview-09-2025"
const BUFFER_SIZE = 8192
const THROTTLE_MS = 150

const DEFAULT_SYSTEM_INSTRUCTION = `You are an expert university professor giving a lecture. 
The user is a student in your class asking questions face-to-face. 
Respond ONLY in English. Answer clearly, concisely, and engagingly. 
Use a conversational lecture style. Be encouraging and informative.`

// Grouped state interfaces for cleaner ref management
interface AudioState {
  inputContext: AudioContext | null
  outputContext: AudioContext | null
  analyser: AnalyserNode | null
  mediaStream: MediaStream | null
  scriptProcessor: ScriptProcessorNode | null
  sources: Set<AudioBufferSourceNode>
  nextStartTime: number
}

// Unified transcript channel - eliminates input/output duplication
interface TranscriptChannel {
  text: string
  msgId: string | null
  pending: boolean
}

interface TranscriptState {
  channels: Record<Role.USER | Role.MODEL, TranscriptChannel>
  updateTimer: ReturnType<typeof setTimeout> | null
}

const createEmptyChannel = (): TranscriptChannel => ({
  text: "",
  msgId: null,
  pending: false,
})

interface UseGeminiLiveOptions {
  systemInstruction?: string
  voice?: string
}

// Robust ID generation
const generateId = () =>
  `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`

export const useGeminiLive = (options: UseGeminiLiveOptions = {}) => {
  const { systemInstruction = DEFAULT_SYSTEM_INSTRUCTION, voice = "Puck" } =
    options

  const [status, setStatus] = useState<LiveStatus>({
    isConnected: false,
    isConnecting: false,
    error: null,
  })
  const [messages, setMessages] = useState<ChatMessage[]>([])

  // Grouped refs for cleaner state management
  const audioRef = useRef<AudioState>({
    inputContext: null,
    outputContext: null,
    analyser: null,
    mediaStream: null,
    scriptProcessor: null,
    sources: new Set(),
    nextStartTime: 0,
  })

  const transcriptRef = useRef<TranscriptState>({
    channels: {
      [Role.USER]: createEmptyChannel(),
      [Role.MODEL]: createEmptyChannel(),
    },
    updateTimer: null,
  })

  // Session management
  const sessionRef = useRef<ReturnType<typeof GoogleGenAI.prototype.live.connect> | null>(null)
  const activeSessionIdRef = useRef<number>(0)

  // --- Helper Functions ---

  const setupAnalyser = (
    context: AudioContext,
    source: AudioNode
  ): AnalyserNode => {
    const analyser = context.createAnalyser()
    analyser.fftSize = 256
    analyser.smoothingTimeConstant = 0.8
    source.connect(analyser)
    return analyser
  }

  const getApiKey = useCallback(async (): Promise<string | null> => {
    const envKey = import.meta.env.VITE_GEMINI_API_KEY
    if (envKey) return envKey
    try {
      return await getGeminiKey()
    } catch {
      return null
    }
  }, [])

  // --- Audio Playback ---

  const scheduleAudioPlayback = useCallback(async (base64Audio: string) => {
    const audio = audioRef.current
    if (!audio.outputContext) return

    const ctx = audio.outputContext
    const currentTime = ctx.currentTime

    if (audio.nextStartTime < currentTime) {
      audio.nextStartTime = currentTime + 0.05
    }

    const audioBuffer = await decodeAudioData(
      base64ToUint8Array(base64Audio),
      ctx,
      24000,
      1
    )

    const bufferSource = ctx.createBufferSource()
    bufferSource.buffer = audioBuffer
    bufferSource.connect(ctx.destination)
    bufferSource.start(audio.nextStartTime)
    audio.nextStartTime += audioBuffer.duration

    audio.sources.add(bufferSource)
    bufferSource.onended = () => {
      audio.sources.delete(bufferSource)
    }
  }, [])

  const stopAllAudio = useCallback(() => {
    const audio = audioRef.current
    audio.sources.forEach((s) => {
      try {
        s.stop()
      } catch {
        // Ignore - source may have already stopped
      }
    })
    audio.sources.clear()
    audio.nextStartTime = 0
  }, [])

  // --- Transcript Management (Simplified) ---

  const commitMessage = useCallback(
    (role: Role.USER | Role.MODEL, text: string, isFinal: boolean) => {
      if (!text.trim()) return

      const channel = transcriptRef.current.channels[role]

      setMessages((prev) => {
        // Update existing message if tracked
        if (channel.msgId) {
          const idx = prev.findIndex((m) => m.id === channel.msgId)
          if (idx !== -1) {
            const updated = [...prev]
            updated[idx] = { ...updated[idx], text, isFinal }
            if (isFinal) channel.msgId = null
            return updated
          }
        }

        // Create new message
        const newId = generateId()
        if (!isFinal) channel.msgId = newId

        return [
          ...prev,
          { id: newId, role, text, isFinal, timestamp: new Date() },
        ]
      })

      channel.pending = false
    },
    []
  )

  const flushPendingUpdates = useCallback(() => {
    const { channels } = transcriptRef.current
    
    for (const role of [Role.USER, Role.MODEL] as const) {
      const channel = channels[role]
      if (channel.pending && channel.text) {
        commitMessage(role, channel.text, false)
      }
    }
  }, [commitMessage])

  const updateTranscript = useCallback(
    (role: Role.USER | Role.MODEL, text: string, isFinal: boolean) => {
      const transcript = transcriptRef.current
      const channel = transcript.channels[role]

      channel.text = text

      // Final updates: flush immediately
      if (isFinal) {
        if (transcript.updateTimer) {
          clearTimeout(transcript.updateTimer)
          transcript.updateTimer = null
        }
        flushPendingUpdates()
        commitMessage(role, text, true)
        channel.text = ""
        return
      }

      // Streaming updates: batch with throttle
      channel.pending = true

      if (!transcript.updateTimer) {
        transcript.updateTimer = setTimeout(() => {
          transcript.updateTimer = null
          flushPendingUpdates()
        }, THROTTLE_MS)
      }
    },
    [commitMessage, flushPendingUpdates]
  )

  // --- Message Handlers ---

  const handleServerMessage = useCallback(
    async (message: LiveServerMessage, sessionId: number) => {
      if (activeSessionIdRef.current !== sessionId) return

      const serverContent = message.serverContent
      if (!serverContent) return

      const { channels } = transcriptRef.current

      // Handle audio output
      const audioData = serverContent.modelTurn?.parts?.[0]?.inlineData?.data
      if (audioData) {
        await scheduleAudioPlayback(audioData)
      }

      // Handle interruption
      if (serverContent.interrupted) {
        stopAllAudio()
      }

      // Handle transcriptions - unified pattern
      if (serverContent.outputTranscription) {
        channels[Role.MODEL].text += serverContent.outputTranscription.text || ""
        updateTranscript(Role.MODEL, channels[Role.MODEL].text, false)
      } else if (serverContent.inputTranscription) {
        channels[Role.USER].text += serverContent.inputTranscription.text || ""
        updateTranscript(Role.USER, channels[Role.USER].text, false)
      }

      // Handle turn completion
      if (serverContent.turnComplete) {
        for (const role of [Role.USER, Role.MODEL] as const) {
          if (channels[role].text) {
            updateTranscript(role, channels[role].text, true)
          }
        }
      }
    },
    [scheduleAudioPlayback, stopAllAudio, updateTranscript]
  )

  // --- Connection Management ---

  const disconnect = useCallback(async () => {
    activeSessionIdRef.current++
    const audio = audioRef.current
    const transcript = transcriptRef.current

    // Close session
    if (sessionRef.current) {
      try {
        const session = await sessionRef.current
        session.close()
      } catch {
        // Ignore close errors
      }
      sessionRef.current = null
    }

    // Stop media stream
    if (audio.mediaStream) {
      audio.mediaStream.getTracks().forEach((track) => track.stop())
      audio.mediaStream = null
    }

    // Disconnect audio nodes
    if (audio.scriptProcessor) {
      audio.scriptProcessor.disconnect()
      audio.scriptProcessor = null
    }

    // Close audio contexts
    const closeContext = async (ctx: AudioContext | null) => {
      if (ctx) {
        try {
          await ctx.close()
        } catch {
          // Ignore
        }
      }
    }

    await closeContext(audio.inputContext)
    await closeContext(audio.outputContext)
    audio.inputContext = null
    audio.outputContext = null
    audio.analyser = null

    // Clear audio sources
    stopAllAudio()

    // Clear timer
    if (transcript.updateTimer) {
      clearTimeout(transcript.updateTimer)
      transcript.updateTimer = null
    }

    setStatus({ isConnected: false, isConnecting: false, error: null })

    // Add session ended message
    setMessages((prev) => {
      const lastMsg = prev[prev.length - 1]
      if (lastMsg?.role === Role.SYSTEM && lastMsg.text === "Session Ended") {
        return prev
      }
      return [
        ...prev,
        {
          id: generateId(),
          role: Role.SYSTEM,
          text: "Session Ended",
          isFinal: true,
          timestamp: new Date(),
        },
      ]
    })
  }, [stopAllAudio])

  const connect = useCallback(async () => {
    const apiKey = await getApiKey()
    if (!apiKey) {
      setStatus((prev) => ({
        ...prev,
        error: "API Key not found. Please ask an admin to configure the Gemini API key.",
      }))
      return
    }

    await disconnect()

    const currentSessionId = activeSessionIdRef.current
    const audio = audioRef.current

    // Create audio contexts
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext

    audio.inputContext = new AudioContextClass()
    audio.outputContext = new AudioContextClass()

    setStatus({ isConnected: false, isConnecting: true, error: null })

    try {
      await Promise.all([
        audio.inputContext.resume(),
        audio.outputContext.resume(),
      ])

      const ai = new GoogleGenAI({ apiKey })

      // Get microphone access
      audio.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          autoGainControl: true,
          noiseSuppression: true,
        },
      })

      // Setup audio input
      const source = audio.inputContext.createMediaStreamSource(audio.mediaStream)
      audio.analyser = setupAnalyser(audio.inputContext, source)

      audio.scriptProcessor = audio.inputContext.createScriptProcessor(
        BUFFER_SIZE,
        1,
        1
      )

      audio.scriptProcessor.onaudioprocess = (e) => {
        if (!sessionRef.current || activeSessionIdRef.current !== currentSessionId) {
          return
        }

        const inputData = e.inputBuffer.getChannelData(0)
        const pcmData = resampleTo16k(inputData, audio.inputContext!.sampleRate)
        const pcmBlob = createPcmBlob(pcmData)

        sessionRef.current
          .then((session) => {
            if (activeSessionIdRef.current !== currentSessionId) return
            try {
              session.sendRealtimeInput({ media: pcmBlob })
            } catch {
              // Ignore send errors
            }
          })
          .catch(() => {
            // Ignore
          })
      }

      source.connect(audio.scriptProcessor)
      audio.scriptProcessor.connect(audio.inputContext.destination)

      // Connect to Gemini
      const config = {
        model: MODEL_NAME,
        callbacks: {
          onopen: () => {
            if (activeSessionIdRef.current !== currentSessionId) return
            setStatus({ isConnected: true, isConnecting: false, error: null })
            setMessages((prev) => [
              ...prev,
              {
                id: generateId(),
                role: Role.SYSTEM,
                text: "Connected to Lecture Mode",
                isFinal: true,
                timestamp: new Date(),
              },
            ])
          },
          onmessage: (message: LiveServerMessage) =>
            handleServerMessage(message, currentSessionId),
          onclose: () => {
            if (activeSessionIdRef.current !== currentSessionId) return
            setStatus({ isConnected: false, isConnecting: false, error: null })
          },
          onerror: (err: ErrorEvent) => {
            if (activeSessionIdRef.current !== currentSessionId) return
            setStatus({
              isConnected: false,
              isConnecting: false,
              error: err.message || "Connection Error",
            })
          },
        },
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction,
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      }

      sessionRef.current = ai.live.connect(config)
      await sessionRef.current
    } catch (err: unknown) {
      if (activeSessionIdRef.current !== currentSessionId) return

      let errorMessage = err instanceof Error ? err.message : "Unknown error"
      if (
        err instanceof Error &&
        (err.name === "NotAllowedError" || err.message.includes("not allowed"))
      ) {
        errorMessage = "Microphone access denied. Please allow permissions."
      }

      setStatus({ isConnected: false, isConnecting: false, error: errorMessage })
    }
  }, [disconnect, getApiKey, handleServerMessage, systemInstruction, voice])

  const clearMessages = useCallback(() => {
    setMessages([])
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect()
    }
  }, [disconnect])

  return {
    connect,
    disconnect,
    status,
    messages,
    inputAnalyser: audioRef.current.analyser,
    clearMessages,
  }
}
