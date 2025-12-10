.PHONY: dev build run clean db-up db-down test up down

# ============================================
# ONE COMMAND TO RULE THEM ALL (from root dir)
# ============================================
# cd .. && docker compose --profile dev up --build

# ============================================
# Local Development (manual)
# ============================================

# Development (local Go, needs db-up first)
dev:
	go run ./cmd/api

# Build
build:
	go build -o ./bin/server ./cmd/api

# Run production binary
run: build
	./bin/server

# Clean build artifacts
clean:
	rm -rf ./bin ./tmp

# ============================================
# Database Only
# ============================================

# Start PostgreSQL only
db-up:
	docker compose up -d postgres

# Stop PostgreSQL
db-down:
	docker compose down

# ============================================
# Full Stack (from server dir)
# ============================================

# Start everything (DB + API + Frontend)
up:
	cd .. && docker compose --profile dev up --build

# Stop everything
down:
	cd .. && docker compose --profile dev down

# ============================================
# Utilities
# ============================================

# Run tests
test:
	go test -v ./...

# Tidy dependencies
tidy:
	go mod tidy

# Format code
fmt:
	go fmt ./...
