.PHONY: all dev dev-bg down logs logs-api logs-db clean frontend backend db acp local

# Default: start MongoDB (Docker) + Go API (host) + Astro Frontend (host)
all: acp

# ============================================
# 🚀 DEVELOPMENT - One command, everything runs
# ============================================
# Starts: PostgreSQL + Go API + Astro Frontend
dev:
	docker compose --profile dev up --build

# Development (detached/background)
dev-bg:
	docker compose --profile dev up --build -d

# ============================================
# 🛑 STOP
# ============================================
down:
	docker compose --profile dev down --remove-orphans

# ============================================
# 📋 LOGS
# ============================================
logs:
	docker compose --profile dev logs -f

logs-api:
	docker compose --profile dev logs -f api

logs-db:
	docker compose --profile dev logs -f mongo

# ============================================
# 🧹 CLEAN
# ============================================
clean:
	docker compose --profile dev down -v

# ============================================
# 📦 LOCAL (without Docker)
# ============================================
# Frontend only (old way)
frontend:
	bun run dev

# Backend only (needs DB running)
backend:
	cd server && go run ./cmd/api

# Database only
db:
	docker compose --profile dev up -d --remove-orphans mongo

# ============================================
# ⚡ LOCAL ACP - DB in Docker, API + Frontend on host (for agy acp)
# ============================================
acp: db
	@until docker exec cognify-db mongosh --quiet --eval "db.adminCommand('ping').ok" >/dev/null 2>&1; do sleep 0.5; done
	@bash -c 'trap "kill 0" EXIT INT TERM; (cd server && PORT=8081 go run ./cmd/api) & bun run dev & wait'

local: acp
