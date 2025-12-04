FROM oven/bun:1 AS builder

WORKDIR /app

COPY package.json bun.lock* ./

RUN bun install --frozen-lockfile

COPY . .

RUN bun run build

FROM oven/bun:1-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4321

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules

EXPOSE 4321

CMD ["bun", "./dist/server/entry.mjs"]

# =============================================================================
# Development Stage - for watch/hot reload
# =============================================================================
FROM oven/bun:1 AS dev

WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install

COPY . .

ENV HOST=0.0.0.0
ENV PORT=4321

EXPOSE 4321

CMD ["bun", "run", "dev", "--host", "0.0.0.0"]
