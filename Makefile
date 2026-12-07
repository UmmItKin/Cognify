.PHONY: all dev dev-bg down logs logs-api logs-db clean frontend backend db acp local

all: acp

dev:
	docker compose --profile dev up --build

dev-bg:
	docker compose --profile dev up --build -d

down:
	docker compose --profile dev down --remove-orphans

logs:
	docker compose --profile dev logs -f

logs-api:
	docker compose --profile dev logs -f api

logs-db:
	docker compose --profile dev logs -f mongo

clean:
	docker compose --profile dev down -v

frontend:
	bun run dev

backend:
	cd server && go run ./cmd/api

db:
	docker compose --profile dev up -d --remove-orphans mongo

acp: db
	@until docker exec cognify-db mongosh --quiet --eval "db.adminCommand('ping').ok" >/dev/null 2>&1; do sleep 0.5; done
	@bash -c 'trap "kill 0" EXIT INT TERM; (cd server && PORT=8081 go run ./cmd/api) & bun run dev & wait'

local: acp
