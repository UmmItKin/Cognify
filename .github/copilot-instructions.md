# Copilot Instructions for HumanizeAI

## Project Overview

This is an Astro + React SPA for AI-powered text tools (humanizer, translator, regex helper, etc.) using multiple LLM backends (Grok, OpenAI-compatible, DeepSeek, Perplexity).

## Tech Stack & Architecture

- **Framework**: Astro 5 with SSR (`output: 'server'`) + Node.js adapter
- **UI**: React 19 with client-only hydration (`client:only="react"`)
- **Styling**: Tailwind CSS v4 with shadcn/ui (new-york style) + Radix UI primitives
- **Routing**: React Router DOM v7 (client-side SPA routing within `AppWrapper.tsx`)
- **State**: localStorage for API keys, settings, and history

## Key Patterns

### Component Architecture
- Entry point: `src/pages/index.astro` → `AppWrapper` (client:only)
- `AppWrapper.tsx` contains `BrowserRouter` + all routes
- Feature components directly call LLM APIs (no backend abstraction)
- UI components in `src/components/ui/` follow shadcn/ui conventions

### AI Prompt System
```
src/prompts/
├── humanizer/     # Mode-specific prompts (normal.md, academic.md, etc.)
├── regex/         # Regex helper prompts
└── *.md           # Other tool prompts (translate, word-finder, etc.)
```
Import prompts as raw strings: `import prompt from "@/prompts/humanizer/normal.md?raw"`

### Multi-Provider API Pattern
Settings stored in localStorage with priority system:
```typescript
const apiPriority = localStorage.getItem("api-priority") // "grok" | "openai" | "deepseek" | "perplexity"
const apiKey = localStorage.getItem(`${provider}-api-key`)
const model = localStorage.getItem(`${provider}-model`)
```

### Styling Conventions
- Use `cn()` from `@/lib/utils` for conditional classes
- CSS variables defined in `src/styles/global.css` (oklch colors)
- Dark mode: `.dark` class on `<html>` element
- Path alias: `@/*` maps to `./src/*`

## Development Commands

```bash
bun install      # Install dependencies
bun run dev      # Start dev server
bun run build    # Production build
bun run preview  # Preview production build
```

## Code Conventions

- Use conventional commit messages
- TypeScript strict mode enabled
- React components use function declarations with named exports
- Toast notifications via `sonner` library (`toast.success()`, `toast.error()`)
- Suppress hydration warnings with `suppressHydrationWarning` on localStorage-dependent elements

## Adding New AI Tools

1. Create prompt in `src/prompts/your-tool.md`
2. Create component in `src/components/YourTool.tsx`
3. Add route in `src/components/AppWrapper.tsx` (Routes + menuItems + routeTitles)
4. Follow existing patterns: API selection → fetch → toast feedback → localStorage history

## Server API Endpoints

`src/pages/api/fetch-url.ts` - CORS proxy for URL fetching (used by APA reference generator)
