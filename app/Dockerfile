# Dockerfile

FROM node:22-alpine AS base
# Apply Alpine security fixes shared by the build, migration and runtime images.
RUN apk upgrade --no-cache

FROM base AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts

# Development server used by docker-compose.yml.
FROM deps AS dev
COPY . .
CMD ["npm", "run", "start:dev"]

FROM deps AS build
COPY . .
RUN npm run build

# One-off migration job: the public schema, then the schema of every IES.
# Prisma CLI and migrations only: no application code and no seeds.
FROM deps AS migrate
# deps skipped install scripts; fetch the Prisma engines now, while root may
# still write to node_modules.
RUN npm rebuild @prisma/engines prisma
COPY prisma.config.ts prisma.tenant.config.ts ./
COPY prisma/schema.prisma ./prisma/
COPY prisma/migrations ./prisma/migrations
COPY prisma/tenant ./prisma/tenant
COPY scripts/migrate-tenants.ts scripts/watch-tenants.ts scripts/grant-app-role.ts ./scripts/
USER node
CMD ["sh", "-c", "npx --no-install prisma migrate deploy && node scripts/migrate-tenants.ts"]

# Production image: runtime dependencies only, unprivileged user.
FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
# Package managers are not needed at runtime and bring their own CVEs.
# vitest and typescript arrive as optional peers of better-auth and
# @nestjs/swagger; the compiled app never loads them.
RUN npm ci --omit=dev --ignore-scripts \
  && npm cache clean --force \
  && rm -rf node_modules/vitest node_modules/@vitest node_modules/typescript \
    node_modules/@commitlint node_modules/@cspell node_modules/@eslint \
  && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn \
    /usr/local/bin/yarnpkg /usr/local/bin/corepack
COPY --from=build /app/dist ./dist
RUN mkdir -p /app/storage /app/report-files \
  && chown node:node /app/storage /app/report-files
USER node
EXPOSE 3000
CMD ["node", "dist/main"]
