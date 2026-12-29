# Dockerfile

# The base image is pinned by digest so every build starts from the same bytes.
# To pick up a new Node 22 patch, resolve the new digest of node:22-alpine
# (docker buildx imagetools inspect node:22-alpine) and replace it here.
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS base
# Apply Alpine security fixes shared by the build, migration and runtime images.
RUN apk upgrade --no-cache

FROM base AS deps
WORKDIR /app
COPY package*.json ./
# The npm download cache lives in a BuildKit cache mount: a changed lockfile
# reuses the tarballs already downloaded instead of fetching every package again.
RUN --mount=type=cache,target=/root/.npm \
  npm ci --ignore-scripts --no-audit --no-fund

# Development server used by deploy/compose/docker-compose.dev.yml.
FROM deps AS dev
COPY . .
CMD ["npm", "run", "start:dev"]

FROM deps AS build
COPY . .
RUN npm run build

# One-off migration job: the public schema, then the schema of every IES.
# Prisma CLI and migrations only: no application code, no seeds and none of the
# development tooling. npm keeps the Prisma CLI with --omit=dev because a runtime
# dependency lists it as an optional peer.
FROM base AS migrate
WORKDIR /app
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm \
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
  && rm -rf node_modules/vitest node_modules/@vitest node_modules/typescript \
    node_modules/@commitlint node_modules/@cspell node_modules/@eslint \
    node_modules/vite node_modules/rolldown node_modules/@rolldown \
    node_modules/lightningcss node_modules/lightningcss-*
# Install scripts were skipped; fetch the Prisma engines now, while root may
# still write to node_modules.
RUN npm rebuild @prisma/engines prisma
COPY prisma.config.ts prisma.tenant.config.ts ./
COPY prisma/schema.prisma ./prisma/
COPY prisma/migrations ./prisma/migrations
COPY prisma/tenant ./prisma/tenant
COPY scripts/check-tenants.ts scripts/migrate-tenants.ts scripts/watch-tenants.ts scripts/grant-app-role.ts ./scripts/
USER node
CMD ["sh", "-c", "npx --no-install prisma migrate deploy && node scripts/migrate-tenants.ts || [ $? -eq 3 ]"]

# Production image: runtime dependencies only, unprivileged user.
FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
# Package managers are not needed at runtime and bring their own CVEs.
# vitest and typescript arrive as optional peers of better-auth and
# @nestjs/swagger; the compiled app never loads them.
# So does the whole Prisma CLI chain (prisma, its studio and dev server, effect,
# pglite) and vite with rolldown and lightningcss: npm keeps them with
# --omit=dev because prisma and vite are devDependencies that a runtime
# dependency lists as optional peers. The app only needs @prisma/client,
# @prisma/adapter-pg and @prisma/client-runtime-utils, which stay.
# --omit=optional is not an option: @css-inline (mailer) ships its native
# binary as an optional dependency.
# The npm cache is a cache mount, so it never lands in the image layer.
RUN --mount=type=cache,target=/root/.npm \
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
  && rm -rf node_modules/vitest node_modules/@vitest node_modules/typescript \
    node_modules/@commitlint node_modules/@cspell node_modules/@eslint \
  && rm -rf node_modules/prisma node_modules/effect node_modules/fast-check \
    node_modules/elkjs node_modules/remeda node_modules/@electric-sql \
    node_modules/@prisma/config node_modules/@prisma/dev \
    node_modules/@prisma/engines node_modules/@prisma/engines-version \
    node_modules/@prisma/fetch-engine node_modules/@prisma/get-platform \
    node_modules/@prisma/query-plan-executor node_modules/@prisma/streams-local \
    node_modules/@prisma/studio-core \
    node_modules/vite node_modules/rolldown node_modules/@rolldown \
    node_modules/lightningcss node_modules/lightningcss-* \
  && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn \
    /usr/local/bin/yarnpkg /usr/local/bin/corepack
COPY --from=build /app/dist ./dist
RUN mkdir -p /app/storage /app/report-files \
  && chown node:node /app/storage /app/report-files
USER node
EXPOSE 3000
# Liveness only: GET /health does not query PostgreSQL or Redis, so a database
# outage never restarts a healthy API. Node is the only tool in the image.
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/main"]
