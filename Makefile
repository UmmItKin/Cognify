.PHONY: all deps build run dev check test clean

WEBKIT_TAG := $(shell pkg-config --exists webkit2gtk-4.1 2>/dev/null && echo webkit2_41 || echo webkit2_40)
GO_TAGS    := desktop,production,$(WEBKIT_TAG)

all: run

node_modules: package.json bun.lock
	bun install --frozen-lockfile
	@touch node_modules

deps:
	@command -v go >/dev/null || { echo "missing: go"; exit 1; }
	@command -v bun >/dev/null || { echo "missing: bun"; exit 1; }
	@pkg-config --exists gtk+-3.0 || { echo "missing: gtk+-3.0 (libgtk-3-dev / gtk3)"; exit 1; }
	@pkg-config --exists webkit2gtk-4.1 || pkg-config --exists webkit2gtk-4.0 || { echo "missing: webkit2gtk-4.1 or webkit2gtk-4.0"; exit 1; }
	bun install --frozen-lockfile
	go mod download

build: node_modules
	bun run build
	go build -tags $(GO_TAGS) -o bin/cognify .

run: build
	./bin/cognify

dev: node_modules
	@if command -v wails >/dev/null; then wails dev -tags $(WEBKIT_TAG); else $(MAKE) run; fi

check: node_modules
	go vet -tags $(GO_TAGS) ./...
	bunx tsc --noEmit
	bunx vue-tsc --noEmit
	bun scripts/check-uno.mjs
	bun scripts/check-contrast.mjs

test:
	go test -tags $(GO_TAGS) ./...

clean:
	rm -rf dist bin
