FROM oven/bun:latest AS builder

WORKDIR /app

COPY package.json bun.lock* ./

RUN bun install --frozen-lockfile

COPY . .

RUN bun run build

FROM oven/bun:latest AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4321

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules

EXPOSE 4321

CMD ["bun", "./dist/server/entry.mjs"]

# Development stage
FROM oven/bun:latest AS dev

WORKDIR /app

# Copy package files
COPY package.json bun.lock* ./

# Install dependencies - use --frozen-lockfile to ensure consistent installs
# If lockfile is outdated, it will fail and you need to run `bun install` locally first
RUN bun install --frozen-lockfile || bun install

COPY . .

ENV NODE_ENV=development
ENV HOST=0.0.0.0
ENV PORT=4321

EXPOSE 4321

CMD ["bun", "run", "dev"]