/**
 * The React version declared GEMINI_FLASHCARD_MODELS and GEMINI_EXAM_MODELS as
 * two separate arrays with byte-identical contents. One list.
 */
export const GEMINI_MODELS = [
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash ⭐ (Recommended)" },
  { value: "gemini-2.0-flash-lite", label: "Gemini 2.0 Flash Lite (Faster)" },
  { value: "gemini-1.5-pro", label: "Gemini 1.5 Pro (Best Quality)" },
  { value: "gemini-1.5-flash", label: "Gemini 1.5 Flash" },
  { value: "gemini-2.5-flash-preview-05-20", label: "Gemini 2.5 Flash Preview" },
]

export const PROVIDER_INFO: Record<
  string,
  { name: string; description: string; url: string; models: { value: string; label: string }[] }
> = {
  agy: {
    name: "Antigravity ACP",
    description: "Uses local agy acp subprocess with your personal subscription quota",
    url: "https://antigravity.google/docs/cli/reference.md",
    models: [{ value: "agy-acp", label: "Default (agy acp)" }],
  },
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
