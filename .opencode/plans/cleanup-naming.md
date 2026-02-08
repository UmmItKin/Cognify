# Plan: Cleanup Remaining "LK AI" / "humanizeAI" References

## Objective
Update remaining configuration files, scripts, and documentation to fully transition to "**Cognify**".

## Scope

### 1. Server Configuration
- **Target**: `server/internal/config/config.go`, `server/.env`, `server/.env.example`
- **Action**: Update default Database URL to `postgres://cognify:cognify_secret@localhost:5432/cognify`.

### 2. Scripts
- **Target**: `init.sh`, `scripts/admin_cli.py`, `restart.sh`
- **Action**:
    - Update DB credentials and container names (`humanizeai-db` -> `cognify-db`).
    - Update CLI descriptions ("LK AI" -> "Cognify").

### 3. Documentation
- **Target**: `.github/copilot-instructions.md`
- **Action**: detailed find-and-replace for project specific terms.

### 4. Lockfile
- **Target**: `bun.lock`
- **Action**: Run `bun install` to refresh the lockfile name.

## Question for User
- The term "humanize" is used in prompts (e.g., "Cannot humanize this text"). Should this be changed (e.g., to "refine" or "process") or kept as a functional description?
  - *Recommendation*: Keep "humanize" when referring to the *action* of making text more human-like, as it's the core function of that specific tool.

## Execution Steps
1.  **Edit `server/internal/config/config.go`**: Update default DB URL.
2.  **Edit `server/.env` & `.env.example`**: Update DB URL.
3.  **Edit `init.sh`**: Update `DB_USER`, `DB_NAME`, `CONTAINER_NAME`, and UI text.
4.  **Edit `scripts/admin_cli.py`**: Update default DB URL and print statements.
5.  **Edit `.github/copilot-instructions.md`**: Update all references.
6.  **Run `bun install`**: Update lockfile.
