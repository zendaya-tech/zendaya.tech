# Image de l'API (NestJS, Prisma). Contexte de build : la racine du monorepo,
# pour le lockfile partagé.
FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY api/package.json api/package.json
COPY packages/theme/package.json packages/theme/package.json
COPY packages/node-server/package.json packages/node-server/package.json
COPY zendaya/package.json zendaya/package.json
COPY dashboard/package.json dashboard/package.json
COPY admin/package.json admin/package.json
RUN npm ci --workspace @zendaya/api --include-workspace-root=false

COPY api/ api/
RUN npm run build -w @zendaya/api
RUN npm ci --omit=dev --workspace @zendaya/api --include-workspace-root=false \
    && mkdir -p api/node_modules

FROM node:22-alpine AS runtime

# /donnees garde les fichiers vendus par la boutique, et l'ancienne base SQLite, reprise une fois.
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 TRUST_PROXY=1 ANCIENNE_BASE=/donnees/zendaya.db FICHIERS_DIR=/donnees/fichiers
WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/api/node_modules ./api/node_modules
COPY --from=build /app/api/package.json /app/api/prisma.config.ts ./api/
COPY --from=build /app/api/prisma ./api/prisma
COPY --from=build /app/api/dist ./api/dist
COPY api/boutique/ api/boutique/
COPY api/telephone/ api/telephone/
COPY api/start.sh api/start.sh
RUN mkdir /donnees && chown node:node /donnees
WORKDIR /app/api

USER node
VOLUME /donnees
EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --start-period=120s --retries=3 \
  CMD wget --quiet --spider http://127.0.0.1:3000/healthz || exit 1

CMD ["sh", "start.sh"]
