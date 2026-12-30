# syntax=docker/dockerfile:1
FROM node:22-alpine AS build

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Install first so code-only changes reuse the dependency layer.
COPY package.json ./
COPY package-lock.json ./
COPY packages/contracts/package.json ./packages/contracts/package.json
RUN npm ci

COPY packages/contracts ./packages/contracts
COPY apps/web ./apps/web
RUN npm run build

FROM node:22-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Next standalone contains only the files required by the Forms service.
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/web/server.js"]

# Small, purpose-built image used by the Kubernetes migration Job. Keeping it
# separate from the web runtime makes the database lifecycle explicit and lets
# the Job run before the web Deployment is created.
FROM node:22-alpine AS migrate

WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
COPY package-lock.json ./
COPY packages/contracts/package.json ./packages/contracts/package.json
RUN npm ci --omit=dev

COPY db/migrations ./db/migrations
RUN test -d /app/db/migrations && \
  test -n "$(find /app/db/migrations -maxdepth 1 -type f -name '*.sql' -print -quit)"
COPY scripts/db-config.mjs ./scripts/db-config.mjs
COPY scripts/db-migrate.mjs ./scripts/db-migrate.mjs
COPY scripts/capture-month-end-snapshots.mjs ./scripts/capture-month-end-snapshots.mjs

USER node
CMD ["node", "scripts/db-migrate.mjs"]

# Keep the Web runtime as the final/default target. `podman build` without an
# explicit --target must never accidentally publish the migration image as the
# application image.
FROM runtime AS web
