# Image de l'application admin (TanStack Start, rendu serveur).
# Contexte de build : la racine du monorepo, pour le lockfile partagé.
FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY api/package.json api/package.json
COPY packages/theme/package.json packages/theme/package.json
COPY packages/node-server/package.json packages/node-server/package.json
COPY zendaya/package.json zendaya/package.json
COPY dashboard/package.json dashboard/package.json
COPY admin/package.json admin/package.json
RUN npm ci

COPY packages/ packages/
COPY admin/ admin/
RUN npm run build -w @zendaya/admin
RUN npm ci --omit=dev --workspace @zendaya/admin --include-workspace-root=false \
    && mkdir -p admin/node_modules

FROM node:22-alpine AS runtime

ENV NODE_ENV=production
WORKDIR /app

# Reproduit la résolution npm : les dépendances existent à la racine et dans le workspace.
COPY --from=build /app/admin/package.json ./admin/package.json
COPY --from=build /app/admin/dist ./admin/dist
COPY --from=build /app/admin/node_modules ./admin/node_modules
COPY --from=build /app/packages/node-server ./server
COPY --from=build /app/node_modules ./node_modules
WORKDIR /app/admin

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --quiet --spider http://127.0.0.1:3000/healthz || exit 1

CMD ["node", "../server/serve.js", "dist", "3000"]
