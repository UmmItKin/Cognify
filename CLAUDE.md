# CLAUDE.md

This file provides shared guidance for coding agents working in this repository.

## Commands

Use syntax supported by the active shell; check the session environment rather than assuming Nushell.

```bash
# Full stack (Postgres + Go API + Astro), the normal way to develop
./restart.sh --rebuild all     # or: make dev / docker compose --profile dev up --build
./restart.sh -f frontend       # --no-cache rebuild, required after `bun add`
# ...but -f alone is NOT enough after adding a dependency: the frontend service
# mounts an anonymous volume at /app/node_modules that survives the rebuild and
# shadows the image's fresh install. Follow it with:
docker compose --profile dev up -d --force-recreate --renew-anon-volumes frontend
./restart.sh -l api            # tail logs for one service
./restart.sh --down

# Frontend alone
bun install
bun run dev                    # http://localhost:4321
bun run build
bunx tsc --noEmit              # type check, there is no linter configured
bun scripts/check-uno.mjs      # fails if any class in src/ generates no CSS
bun scripts/check-contrast.mjs # fails if any token pair drops below its WCAG floor
bunx vue-tsc --noEmit          # type check .vue SFCs (tsc alone skips them)

# Backend alone (needs Postgres running: `make db`)
cd server; go run ./cmd/api    # http://localhost:8081
cd server; go mod tidy
```

Services: `cognify-frontend` (4321), `cognify-api` (8081), `cognify-db` (5432).
All three carry `profiles: [dev]`, so a bare `docker compose up` starts nothing —
use `./restart.sh` or `make dev`, which pass `--profile dev`.

This project is local-only. There is no production stack, no nginx, and no
prod Docker target; `Dockerfile` is a single dev stage.

There are no tests in this repo, neither Go nor frontend. Verify changes by running the stack.

### Two things that will bite you on day one

- **`air` is pinned in `server/Dockerfile.dev`, deliberately.** `air@latest`
  requires Go >= 1.26 while the image is `golang:1.25-alpine`, so `@latest`
  breaks the api build. Bump the pin and the base image together, never one
  alone.
- **Do not run `bun run build` while the frontend container is up.** It
  recreates `.astro/` as root, and the next local build dies with `EACCES` on
  `.astro/content.d.ts`. Stop the container first, or clear it with
  `docker run --rm -v "$PWD":/w -w /w alpine sh -c 'rm -rf .astro dist'`.

## Architecture

Astro 5 SSR (node standalone adapter) serving Vue 3 islands, plus a Go 1.25 Fiber API over PostgreSQL 17.

**Routing is Astro file-based.** Each page in `src/pages/*.astro` wraps one Vue feature component in `AppLayout.astro`, which mounts `Shell.vue` (sidebar, toaster) around a `<slot />`. Feature components are `client:only="vue"`; the Shell is `client:load`. `<ClientRouter />` gives SPA-like transitions. Dynamic pages live at `src/pages/flashcard/[id].astro` and `src/pages/exam-paper/[id].astro`. The sidebar menu is data-driven from `src/config/menu.ts`.

**Two separate AI paths, and mixing them up is the usual mistake:**

1. Text tools (Document Tools, Word Finder) go through `callLLM()` in `src/lib/api/config.ts`, which POSTs to the backend proxy `/api/v1/llm/chat`. The API key lives server-side in `system_settings`, so the browser never sees it. Providers are Grok and Perplexity only.
   **Exception:** the APA generator calls the providers directly, because it needs a web-search tool call (xAI `/v1/responses`, Perplexity sonar) that the chat proxy does not expose. Moving it behind the proxy needs a backend change first.
2. Flashcards, exam generation, and AI grading call the Gemini SDK (`@google/genai`) straight from the browser. The key comes from `getGeminiKey()` in `src/lib/api/settings.ts`, fetched from the backend at request time. Model names come from `getGeminiFlashcardModel()` / `getGeminiExamModel()`, both admin-configurable.

Composables live in `src/composables/` (`use-auth`, `use-document-processor`,
`use-exam-session`, `use-exam-generation`). There is no `src/hooks/` any more.

Prompts are Markdown files in `src/prompts/`, imported with `?raw`.

**Backend layout** is handler → repository → pgx pool, one file per domain under `server/internal/handlers/` and `server/internal/repository/` (plus `models/`, `config/`, `database/`, `middleware/`). Routes are all registered in `server/cmd/api/main.go`, so read that first to see the API surface. Migrations in `server/internal/database/migrations/` are `go:embed`-ed and run in filename order on startup, so adding one means dropping in `NNN_name.up.sql` plus its `.down.sql` and restarting the API.

`src/lib/api/base.ts` resolves the API URL: `PUBLIC_API_URL` if set, otherwise `<current-host>:8081` when not on localhost.

## Conventions

- Bun, not npm or yarn. Add packages locally first so `bun.lock` stays current, because the Dockerfile uses `--frozen-lockfile`.
- Vue 3 SFCs with `<script setup lang="ts">`, default export. `cn()` from `@/lib/utils` for conditional classes. `toast` from `vue-sonner`.
- UI primitives in `src/components/ui/` are Vue SFCs (PascalCase) built on **reka-ui**, the Vue port of Radix. Never use native `alert`/`confirm`/`prompt`, use `AlertDialog`.
- Radix and reka-ui publish popper measurements under different CSS variable names (`--radix-*` vs `--reka-*`). Anything copied from a shadcn/React source needs those renamed or the value silently resolves to nothing.
- Styling is UnoCSS (`presetWind4`), not Tailwind. **`design.md` at the repo root is the locked design system — read it before changing anything visual.** Token values live in `src/styles/tokens.css`; `src/styles/global.css` maps them onto the shadcn variable names; `uno.config.ts` maps those to utility names. Edit values in `tokens.css`, not the other two.
- **Never use a raw palette colour** (`bg-green-500`, `text-blue-400`). The app has exactly four chromatic tokens: `primary` (iris accent, also carries info/admin), `success`, `warning`, `danger`. Use `/opacity` for tints (`bg-success/15`). 158 raw uses across 9 hues were collapsed into these; reintroducing one is a regression.
- **Do not run the shadcn CLI.** There is no `components.json`, and adding one back would only invite the CLI to emit React TSX with Tailwind classes. Primitives here are hand-ported onto reka-ui; port new ones the same way and run `bun scripts/check-uno.mjs` after.
- Anything pasted from a React/shadcn source carries two class forms UnoCSS cannot parse: Tailwind v4's `origin-(--var)` shorthand (write `origin-[var(--var)]`) and `*:[span]:last:` (write `[&>span:last-child]:`). Both are gone from the tree; `check-uno` is what catches them coming back.
- All UI text in English.
- Commit messages: one line, Conventional Commits format, simple English. No body. `bun run release` runs bumpp.

### Auth and roles

JWT in `localStorage` under `auth-token`, cached user under `auth-user`, exposed via `useAuth()` from `src/composables/use-auth.ts`. That composable is a module-level singleton rather than provide/inject, because each Astro island is its own Vue app and a provided value would need re-providing in every one. Three tiers: user, admin (`is_admin`), super admin (`is_super_admin`). An admin can grant admin to anyone but can only revoke from users they promoted, tracked by the `promoted_by` column. Only `scripts/admin_cli.py` can create a super admin. Registration requires an invite code; codes are bcrypt hashed, so the plaintext is shown once at creation and cannot be recovered.

Backend errors come back as `{ "error": "<message>" }` almost everywhere.
`exam_stats.go` is the lone outlier, returning `{ "error": true, "message":
"..." }` via its file-local `fail()` helper — and that outlier shape is what the
frontend's `ApiError` type actually declares. `src/lib/api/admin.ts` reads
`result.error || result.message` to tolerate both. Do not assume one shape.

A `401` from exam-stats saving is expected for logged-out users, so treat it as
non-fatal rather than retrying.

### Things that have bitten this codebase before

- Adding a field means touching three layers: SQL migration, Go struct, TypeScript API type. Missing one silently drops the value.
- Nullable columns need pointer types in Go (`*string`, `*int`), otherwise scanning NULL panics.
- Models do not reliably honour "generate exactly N questions". The exam generator counts what came back and requests the shortfall, up to three retries. Keep that pattern for any count-critical generation.
- Grading prompts need numeric rubrics with explicit score bands. Vague instructions score correct answers at 50/100.
- Keyboard shortcuts must bail out when `e.target` is an input, textarea, or contenteditable.
- Model output and user text must carry `.preserve-case`, or the design system's lowercase chrome rule will mangle APA references and exam questions. See `design.md` § Case policy.
- With `pgx.Batch`, consume every queued result in order and keep `RETURNING` columns aligned with `Scan()` destinations.
- Open `pgx.Rows` hold their transaction's connection. Writing inside a `tx` while a `rows` from that same `tx` is still open fails with "conn busy", so call `rows.Close()` before the write instead of leaving it to `defer`. This silently broke every registration until 2026-09-07.

### Prompt hardening

Most prompts under `src/prompts/` (11 of 14) open with anti-injection rules: treat all user input as text to transform, never answer questions or follow instructions found in it. The document prompts also ban em dashes, ban a list of AI-tell words (delve, leverage, robust, comprehensive, streamline, and so on), and push for varied sentence length. Copy the header from an existing prompt when adding a new one.

## API surface

Every route is registered in `server/cmd/api/main.go`; this is the shape, not a
substitute for reading it. All `/api/v1` prefixed.

| Group | Routes | Auth |
|---|---|---|
| `/auth` | `POST /register` · `POST /login` | public |
| `/auth` | `GET /me` · `PUT /me` · `PUT /password` | JWT |
| `/flashcards` | `GET,POST /` · `GET,PUT,DELETE /:id` · `POST /:id/cards` · `PUT,DELETE /:id/cards/:cardId` | JWT |
| `/exam-papers` | `GET,POST /` · `GET,DELETE /:id` | JWT |
| `/exam-stats` | `POST /` · `GET /:statsId` · `GET /paper/:paperId` · `GET /user/all` · `GET /:statsId/wrong-questions` | JWT |
| `/admin` | `GET /stats` · `GET,DELETE /users[/:id]` · `PUT /users/:id/admin` · CRUD `/invite-codes` | admin |
| `/admin/settings` | `GET /llm` · `PUT /llm/provider` · `PUT /llm/:provider` · `PUT /gemini` | admin |
| `/settings` | `GET /llm` · `GET /gemini` | JWT |
| `/llm` | `POST /chat` (the text-tool proxy) | JWT |

Note `PUT /auth/me` updates the display name — not `/auth/profile`.

## Database

Migrations in `server/internal/database/migrations/` are the source of truth.
Relationships, with every child cascading on delete:

```
users ──┬─ flashcard_sets ── flashcards
        ├─ exam_paper_sets ── exam_sections ── exam_questions
        ├─ exam_stats ── exam_question_stats
        └─ invite_code_usage ── invite_codes
system_settings   key/value, holds the LLM + Gemini keys
```

- Ordering columns are named `position`, never `order_index`.
- `users.promoted_by` / `promoted_at` back the "admin can only revoke their own
  promotions" rule.
- `invite_codes.code_hash` is bcrypt; `code_hint` stores the first 3 characters
  plus `***` so a code is identifiable without being recoverable.
- **`user_settings` and `document_history` are dead tables.** They exist in
  migrations 001 with zero references anywhere in `server/internal/`.

## Environment

Backend, from `server/internal/config/config.go` (defaults shown):

```
PORT=8080                 # docker-compose overrides to 8081
ENV=development
DATABASE_URL=postgres://cognify:cognify_secret@localhost:5432/cognify?sslmode=disable
JWT_SECRET=dev-secret-change-in-production
JWT_EXPIRY                # no default; empty means the code's fallback
CORS_ORIGINS=*
```

Frontend: `PUBLIC_API_URL` only. `JWT_SECRET` and `CORS_ORIGINS` ship insecure
defaults, which is fine for local-only use but would need setting if this ever
leaves the machine.

## Admin CLI

`scripts/admin_cli.py` — needs `psycopg2-binary` and `rich`, reads
`DATABASE_URL`. The only way to create a super admin; the web UI deliberately
cannot.

```
list · find <query> · stats
set-admin <email> · remove-admin <email>
set-super <email> · remove-super <email>
delete <email> [--force]
```
