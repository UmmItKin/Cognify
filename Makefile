.PHONY: all build dev check clean

all: build
	./bin/cognify

build:
	bun run build
	go build -tags webkit2_41 -o bin/cognify .

dev: all

check:
	go vet -tags webkit2_41 ./...
	bunx tsc --noEmit
	bunx vue-tsc --noEmit
	bun scripts/check-uno.mjs
	bun scripts/check-contrast.mjs

clean:
	rm -rf dist bin
