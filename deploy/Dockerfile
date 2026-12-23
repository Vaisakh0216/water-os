# One build for the whole monorepo, then a small target per app.
# Used by deploy/docker-compose.yml; see deploy/README.md.
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
# The browser apps call the API directly, so its public address is baked in at build time.
ARG VITE_API_URL
ARG VITE_TENANT=saraab
ENV VITE_API_URL=$VITE_API_URL VITE_TENANT=$VITE_TENANT NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

# API, and the one-off migrate/seed jobs (same files, different command).
FROM node:22-slim AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app /app
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["node", "dist/main.js"]

FROM node:22-slim AS admin
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /app /app
WORKDIR /app/apps/admin-web
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "--port", "3000"]

# HTTPS front door: serves the driver and customer apps and proxies admin and API.
FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/driver-app/dist /srv/driver
COPY --from=build /app/apps/customer-app/dist /srv/app
