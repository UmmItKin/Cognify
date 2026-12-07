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
