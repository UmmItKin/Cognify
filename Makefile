.PHONY: dev prod down logs clean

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
# 🏭 PRODUCTION
# ============================================
prod:
	docker compose --profile prod up --build -d

# ============================================
# 🛑 STOP
# ============================================
down:
	docker compose --profile dev down
	docker compose --profile prod down

# ============================================
# 📋 LOGS
# ============================================
logs:
	docker compose --profile dev logs -f

logs-api:
	docker compose --profile dev logs -f api

logs-db:
	docker compose --profile dev logs -f postgres

# ============================================
# 🧹 CLEAN
# ============================================
clean:
	docker compose --profile dev down -v
	docker compose --profile prod down -v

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
	docker compose --profile dev up -d postgres
