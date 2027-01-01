# syntax=docker/dockerfile:1

# 1. L'app web. Elle partage les types de l'API.
FROM node:24-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY api/src/types.ts api/src/site.ts ../api/src/
COPY web/ ./
RUN npm run build

# 2. Les dépendances du serveur. Debian, comme l'image finale : le dessin des
# aperçus utilise un module compilé.
FROM node:24-trixie-slim AS api
WORKDIR /src
COPY api/package.json api/package-lock.json ./
RUN npm ci --omit=dev

# 3. L'image finale : Node et des fichiers, sans shell ni root
FROM gcr.io/distroless/nodejs24-debian13:nonroot
WORKDIR /app
COPY --from=api /src/node_modules ./node_modules
COPY api/package.json ./
COPY api/src ./src
COPY --from=web /src/web/dist /web
ENV NODE_ENV=production WEB_DIR=/web PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s CMD ["/nodejs/bin/node", "src/main.ts", "health"]
CMD ["src/main.ts"]
