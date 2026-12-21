# ── Stage 1: deps ─────────────────────────────────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --frozen-lockfile

# ── Stage 2: builder ──────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Build-time env vars. NEXT_PUBLIC_* values are inlined into the bundle at build
# time. Anything not passed falls back to .env. Empty values are unset before
# the build, because an empty env var would otherwise override the .env value.
#
# APP_ENV=staging builds against NEXT_STAGING_API_BASE_URL, and
# APP_ENV=production against NEXT_PUBLIC_API_BASE_URL. Set it explicitly here:
# git is not in this image, so next.config.ts cannot detect the branch.
ARG APP_ENV
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_STAGING_API_BASE_URL
ARG NEXT_PUBLIC_WEBSOCKET_HOST_URL
ARG NEXT_PUBLIC_PUSHER_APP_KEY
ARG NEXT_PUBLIC_PUSHER_HOST
ARG NEXT_PUBLIC_PUSHER_CLUSTER
ARG NEXT_PUBLIC_MAPBOX_TOKEN
ARG NEXT_PUBLIC_SENTRY_DSN

RUN for v in APP_ENV NEXT_PUBLIC_API_BASE_URL NEXT_STAGING_API_BASE_URL \
             NEXT_PUBLIC_WEBSOCKET_HOST_URL NEXT_PUBLIC_PUSHER_APP_KEY \
             NEXT_PUBLIC_PUSHER_HOST NEXT_PUBLIC_PUSHER_CLUSTER \
             NEXT_PUBLIC_MAPBOX_TOKEN NEXT_PUBLIC_SENTRY_DSN; do \
      eval "[ -n \"\${$v}\" ] || unset $v"; \
    done \
 && npm run build

# ── Stage 3: runner ───────────────────────────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["node", "server.js"]
