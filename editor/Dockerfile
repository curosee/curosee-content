# Editor image for Coolify ("Dockerfile" build pack, base directory /editor) or any container host.
# Build: npm ci from the lockfile (sha512-verified packages), then Vite. Serve: Caddy with the CSP from deploy/Caddyfile.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# /version.json names the curosee-content commit this image was built from, so the deploy pipeline
# (curosee/curosee.com .github/workflows/deploy-editor.yml) can prove the new image is live. The pipeline
# sets the build variable CONTENT_REF to that commit; Coolify passes build variables as build args, and
# SOURCE_COMMIT when "Include Source Commit in Build" is on. Anything but a full SHA is written as "unknown".
# Declared after the build so a new commit does not invalidate the npm ci and Vite layers.
ARG CONTENT_REF=""
ARG SOURCE_COMMIT=""
RUN commit="${CONTENT_REF:-$SOURCE_COMMIT}"; \
    case "$commit" in *[!0-9a-f]*|"") commit=unknown ;; esac; \
    [ "${#commit}" -eq 40 ] || commit=unknown; \
    printf '{"commit":"%s"}\n' "$commit" > dist/version.json

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80
# Liveness for Docker and Coolify (Coolify's healthcheck: path /version.json, port 80).
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/version.json || exit 1
