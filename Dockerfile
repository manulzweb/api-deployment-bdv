# Dockerfile

# --- Build: compiles the NestJS app and the Prisma client ---
FROM node:22-alpine AS build
WORKDIR /usr/src/app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# --- Runtime: production dependencies only, non-root user ---
FROM node:22-alpine
WORKDIR /usr/src/app
COPY package*.json ./
# npm/yarn/corepack are not needed at runtime and bring their own CVEs.
RUN npm ci --omit=dev --ignore-scripts \
  && npm cache clean --force \
  && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn \
    /usr/local/bin/yarnpkg /usr/local/bin/corepack
COPY --from=build /usr/src/app/dist ./dist
USER node
EXPOSE 3002
CMD ["node", "dist/main"]
