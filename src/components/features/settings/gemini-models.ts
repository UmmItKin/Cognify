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
}
