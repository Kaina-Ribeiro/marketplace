# syntax=docker/dockerfile:1
# Production image: three stages on the same Node 24 base. Only the self-contained
# .next/standalone folder reaches the final image, which runs as the unprivileged `node` user,
# applies migrations on boot and reports health through /api/health.

# Node 24 on Debian bookworm, pinned by digest (audit 2026-12-09, X08): a new push of the tag cannot change
# the image unseen. To move it: `docker buildx imagetools inspect node:24-bookworm-slim`, then the digest here.
ARG NODE_IMAGE=node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

# 1. deps: install exactly what the lockfile says (build scripts limited by pnpm-workspace.yaml).
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# 2. build: compile the app into .next/standalone (with static files and migrations copied in).
FROM ${NODE_IMAGE} AS build
WORKDIR /app
RUN corepack enable
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Public URL baked into client code at build time (not a secret).
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
# Placeholders so src/lib/env.ts validates while Next.js loads route modules. The database is
# never connected (no page reads it at build time). Both are absent from the final image: the
# runner stage sets no APP_ENV, so a deploy that forgets it refuses to start.
ENV DATABASE_URL=postgres://build:build@127.0.0.1:5432/build \
    APP_ENV=local
RUN pnpm build

# 3. runner: the standalone server only. Real configuration comes from the container's env.
FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    RUN_MIGRATIONS_ON_BOOT=1 \
    KEEP_ALIVE_TIMEOUT=65000
# KEEP_ALIVE_TIMEOUT: Node closes an idle connection after 5 s, sooner than a proxy in front that keeps
# it longer, which then sends a request into a closed socket (a 502 now and then). 65 s outlasts the
# usual 60 s of proxies. Read by the standalone server.js (audit 2026-12-09, O08).
# App files stay owned by root (read-only for the app); only Next.js's cache dir is writable.
COPY --from=build /app/.next/standalone ./
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
EXPOSE 3000
# Every 30 s, since each check starts a `node`: three failures in a row (a database silent for 1.5 min)
# make it unhealthy. A late routine of the orders answers 200 and never does (src/lib/health.ts).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
