# docker\Dockerfile
# ---------------------------------------------------------
# Builder Stage
# ---------------------------------------------------------
FROM node:22-slim AS builder

WORKDIR /app

# Install system dependencies for building native modules
RUN apt-get update && \
    apt-get install -y python3 g++ make git curl && \
    rm -rf /var/lib/apt/lists/*

# Use a process manager to run both services
RUN npm install -g pm2

# Copy process configuration
COPY ecosystem.config.js ./

# Install pnpm globally
RUN npm install -g pnpm@9

# Copy root package files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# Copy patches
COPY patches ./patches

# Copy package.json files for caching
COPY apps/cli/package.json apps/cli/
COPY apps/web/package.json apps/web/
COPY apps/workers/package.json apps/workers/
COPY packages/sdk/package.json packages/sdk/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/

# Install all dependencies (dev + prod)
RUN pnpm install --frozen-lockfile

# Copy the full source code
COPY apps ./apps
COPY packages ./packages
COPY tooling ./tooling
COPY patches ./patches

# Build shared packages first
RUN pnpm --filter packages/db... build
RUN pnpm --filter packages/sdk... build
RUN pnpm --filter packages/shared... build

# Build apps individually
RUN pnpm --filter apps/web... build
RUN pnpm --filter apps/workers... build

# ---------------------------------------------------------
# Production Stage
# ---------------------------------------------------------
FROM node:22-slim AS runner

WORKDIR /app

# Install pnpm
RUN npm install -g pnpm@9

# Copy root package files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# Copy package.json files for caching
COPY apps/web/package.json apps/web/
COPY apps/workers/package.json apps/workers/
COPY packages/sdk/package.json packages/sdk/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/

# Install only production dependencies
RUN pnpm install --frozen-lockfile --prod

# Copy built outputs from builder
COPY --from=builder /app/apps/web/.next ./apps/web/.next
COPY --from=builder /app/apps/web/public ./apps/web/public
COPY --from=builder /app/apps/workers/dist ./apps/workers/dist
COPY --from=builder /app/packages/sdk/dist ./packages/sdk/dist
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/db/dist ./packages/db/dist

# Expose port for web app
EXPOSE 3000

# Start both services
CMD ["pm2-runtime", "ecosystem.config.js"]

# Start web server
WORKDIR /app/apps/web
CMD ["node", ".next/server/main.js"]
