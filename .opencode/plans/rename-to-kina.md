# Plan: Rename Project to "Kina"

## Objective
Rename the project from "humanizeAI" (and "LK AI") to "**Kina**" to reflect a friendlier, more cohesive brand identity aligned with "UmmIt Kin".

## Scope of Changes

### 1. Backend Refactoring (Go)
- **Target**: `server/go.mod`, `server/**/*.go`
- **Action**:
    - Update module name in `go.mod`: `github.com/UmmItKin/humanizeAI/server` -> `github.com/UmmItKin/kina/server`
    - Global find-and-replace of the module import path in all `.go` files.

### 2. Frontend Rebranding (Astro/React)
- **Target**: `package.json`, `src/config/menu.ts`, `src/layouts/AppLayout.astro`, `src/components/layout/Shell.tsx`, `src/components/layout/HomePage.tsx`
- **Action**:
    - Update `package.json` name to `kina`.
    - Update UI text "LK AI" / "humanizeAI" to "**Kina**".
    - Update page titles and meta descriptions.

### 3. Docker & Infrastructure
- **Target**: `docker-compose.yml`, `restart.sh`, `Makefile`
- **Action**:
    - Rename services: `api` -> `kina-api` (internal reference can stay `api`, but container names should update).
    - Rename images: `humanizeai-backend` -> `kina-backend`.
    - Update helper scripts (`restart.sh`, `Makefile`) to reflect new container names.

### 4. Documentation
- **Target**: `README.md`
- **Action**:
    - Change main title to "**Kina**".
    - Update descriptions to use the new name.

## Execution Steps

1.  **Backend Module Rename**:
    - Edit `server/go.mod`.
    - Run `grep -r "github.com/UmmItKin/humanizeAI/server" server/ | xargs sed -i 's|github.com/UmmItKin/humanizeAI/server|github.com/UmmItKin/kina/server|g'` (Simulated via `edit` tool for safety).

2.  **Frontend Branding Update**:
    - Edit `src/config/menu.ts`: Change "LK AI" to "Kina".
    - Edit `src/layouts/AppLayout.astro`: Change default title.
    - Edit `src/components/layout/Shell.tsx`: Update sidebar logo text.
    - Edit `package.json`: Update project name.

3.  **Infrastructure Update**:
    - Edit `docker-compose.yml`: Update `image` and `container_name` fields.
    - Edit `restart.sh`: Update service/image references.

4.  **Verification**:
    - Run `./restart.sh --rebuild all` to ensure all services build and start with the new names.
    - Verify the UI shows "Kina".

## Post-Execution (User Action)
- You may want to rename the root directory: `mv humanizeAI kina`
- You may want to update the git remote URL if the repository is renamed on GitHub.
