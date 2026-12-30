# Image du site public. Le contexte de build est la racine du monorepo :
# le lockfile et les workspaces y vivent.
FROM node:22-alpine AS build

WORKDIR /app

# Les manifestes d'abord : la couche d'installation reste en cache tant que
# les dépendances ne bougent pas.
COPY package.json package-lock.json ./
COPY api/package.json api/package.json
COPY packages/theme/package.json packages/theme/package.json
COPY packages/node-server/package.json packages/node-server/package.json
COPY zendaya/package.json zendaya/package.json
COPY dashboard/package.json dashboard/package.json
COPY admin/package.json admin/package.json
RUN npm ci

COPY packages/ packages/
COPY zendaya/ zendaya/
RUN npm run check -w @zendaya/site && npm run build -w @zendaya/site

FROM nginx:1.28-alpine AS runtime

COPY zendaya/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/zendaya/dist /usr/share/nginx/html
# Une configuration fausse arrête la construction, pas le site en ligne.
RUN nginx -t

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --quiet --spider http://127.0.0.1/healthz || exit 1
