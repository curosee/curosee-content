# Editor image for Coolify ("Dockerfile" build pack, base directory /editor) or any container host.
# Build: npm ci from the lockfile (sha512-verified packages), then Vite. Serve: Caddy with the CSP from deploy/Caddyfile.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80
