FROM oven/bun:1 AS builder

WORKDIR /app

COPY package.json bun.lock* ./

RUN bun install --frozen-lockfile && bun add @astrojs/node

COPY . .

# Create Docker-specific astro config with Node adapter
# Since the current astro.config.mjs is using vercel adapter.
RUN cat > astro.config.docker.mjs << 'EOF'
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import icon from 'astro-icon';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  vite: { plugins: [tailwindcss()] },
  devToolbar: { enabled: false },
  integrations: [react(), icon()],
});
EOF

RUN mv astro.config.mjs astro.config.mjs.bak && \
    mv astro.config.docker.mjs astro.config.mjs && \
    bun run build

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
RUN bun install && bun add @astrojs/node

COPY . .

# Create Docker-specific astro config with Node adapter
RUN cat > astro.config.docker.mjs << 'EOF'
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import icon from 'astro-icon';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  vite: { plugins: [tailwindcss()] },
  devToolbar: { enabled: false },
  integrations: [react(), icon()],
});
EOF

RUN mv astro.config.mjs astro.config.mjs.bak && \
    mv astro.config.docker.mjs astro.config.mjs

ENV HOST=0.0.0.0
ENV PORT=4321

EXPOSE 4321

CMD ["bun", "run", "dev", "--host", "0.0.0.0"]
