

FROM node:22-slim AS base

# Install dependencies only when needed
FROM base AS deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json* ./
# Cache npm artifacts to speed up install
RUN --mount=type=cache,target=/root/.npm npm ci

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Run build
ENV NEXT_TELEMETRY_DISABLED=1
# Build with a placeholder basePath; the entrypoint applies URL_BASE at start.
ENV PLEXMO_URL_BASE_PLACEHOLDER=1
# Cache next.js build artifacts
RUN --mount=type=cache,target=/app/.next/cache npm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Install gosu (replacement for su-exec)
RUN apt-get update && apt-get install -y --no-install-recommends \
    gosu \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --system --gid 1001 nodejs
RUN useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=builder /app/public ./public

# Set the correct permission for prerender cache
RUN mkdir .next
RUN chown nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Copy entrypoint script
COPY scripts/docker-entrypoint.sh /app/scripts/docker-entrypoint.sh
RUN chmod +x /app/scripts/docker-entrypoint.sh

# Pristine copies of every file carrying the basePath placeholder, so URL_BASE
# can be changed between restarts (scripts/apply-url-base.mjs).
COPY scripts/apply-url-base.mjs /app/scripts/apply-url-base.mjs
RUN node /app/scripts/apply-url-base.mjs --snapshot

# We start as root to allow the entrypoint to change permissions/UIDs
# USER nextjs <- Removed, handled in entrypoint

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# The slim image has no curl; Node's built-in fetch does the probe (under URL_BASE
# when set — the health route moves with the base path).
HEALTHCHECK --interval=60s --timeout=5s --start-period=60s --retries=3     CMD node -e "const b=(process.env.URL_BASE||'').trim().replace(/\/+$/,'');fetch('http://127.0.0.1:'+(process.env.PORT||3000)+(b&&b[0]!=='/'?'/':'')+b+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]
CMD ["node", "server.js"]

