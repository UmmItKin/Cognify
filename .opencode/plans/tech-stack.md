# Cognify - Tech Stack Reference

## Project Overview
Cognify is an AI-powered academic toolkit. The project lives at `/mnt/4tbhdd/Git/UmmIt Kin/humanizeAI/` (directory not yet renamed from humanizeAI). Current version: `2.0.0-beta.2`.

## Frontend
- **Framework**: Astro 5 (`astro@^5.16.16`) with React 19 integration (`@astrojs/react`)
- **UI**: React 19, Radix UI primitives (dialog, select, tabs, accordion, alert-dialog, etc.), Lucide React icons, Iconify
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`), `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`
- **Markdown**: `react-markdown`, `shiki` (syntax highlighting with `@shikijs/transformers`)
- **Toasts**: `sonner`
- **Themes**: `next-themes`
- **Google AI SDK**: `@google/genai` (used client-side for Flashcard & Exam Paper generators)
- **Package manager**: bun (NOT npm)
- **Build**: `bun run build` (runs `astro build`)
- **Dev server port**: 4321

## Backend
- **Language**: Go 1.25
- **Web framework**: Fiber v2 (`gofiber/fiber/v2`)
- **Database driver**: pgx v5 (`jackc/pgx/v5`) - direct SQL, no ORM
- **Auth**: JWT (`golang-jwt/jwt/v5`), bcrypt (`golang.org/x/crypto`)
- **Validation**: `go-playground/validator/v10`
- **Config**: `joho/godotenv`
- **Dev tool**: Air (hot reload via `.air.toml`)
- **API port**: 8081

## Database
- **PostgreSQL 17** (Alpine image: `postgres:17-alpine`)
- Container: `cognify-db`, port 5432
- Credentials: `cognify` / `cognify_secret` / database `cognify`

## Docker Setup
- **Dev profile** (`--profile dev`): postgres, api, frontend
- **Prod profile** (`--profile prod`): app (production frontend build), nginx
- Containers: `cognify-db`, `cognify-api`, `cognify-frontend`
- Helper scripts: `restart.sh` (rebuild/restart/logs/status), `init.sh` (admin account setup)

## AI Providers (current)
Two-tier system:
1. **LLM Providers** (admin-selectable, proxied through backend):
   - **Grok** (xAI) - OpenAI-compatible API
   - **Perplexity** - OpenAI-compatible API
   - Used for: Document Tools (humanize text), Translate, Word Finder
2. **Gemini** (Google, separate config):
   - Uses `@google/genai` SDK client-side
   - Used for: Flashcard Generator, Exam Paper Generator
   - Has its own API key and model settings in admin panel

**Removed providers**: DeepSeek, OpenAI (removed in commit 4a22df6)

## Features (current)
- Document Tools (humanize/rewrite text with multiple modes: academic, chit-chat, enhanced, grammar-fix, normal, shorten, with-diff)
- Word Finder (vocabulary lookup)
- Translate
- APA Reference Generator
- Flashcard Generator (Gemini-powered)
- Exam Paper Generator (Gemini-powered)
- Admin dashboard (user management, provider config, system settings)
- Pricing page

**Removed features**: Lecture Mode, Regex Helper, Linux Command, History, OTP Login (removed in commit 1985fea)

## Key Architecture Notes
- WordFinder.tsx uses a legacy direct-API pattern (reads from localStorage, not the backend proxy)
- Flashcard/Exam generators have an in-component "history" ViewMode for viewing saved server-side items - this is NOT the removed History feature
- Prompts live in `src/prompts/documents/*.md` (7 mode-specific prompt files)
- The term "humanize" is kept as a verb in prompts/UI (it describes the action), while the project name is "Cognify"
