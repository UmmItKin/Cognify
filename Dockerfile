FROM oven/bun:latest
WORKDIR /app
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile || bun install
COPY . .
ENV NODE_ENV=development HOST=0.0.0.0 PORT=4321
EXPOSE 4321
CMD ["bun", "run", "dev"]
