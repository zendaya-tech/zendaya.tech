# Image du site public. Le contexte de build est la racine du monorepo :
# le lockfile et les workspaces y vivent.
FROM node:22-alpine AS build

WORKDIR /app

# Les manifestes d'abord : la couche d'installation reste en cache tant que
# les dépendances ne bougent pas.
COPY package.json package-lock.json ./
COPY zendaya/package.json zendaya/package.json
RUN npm ci

COPY zendaya/ zendaya/
RUN npm run check -w @zendaya/site && npm run build -w @zendaya/site

FROM nginx:1.28-alpine AS runtime

COPY zendaya/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/zendaya/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --quiet --spider http://127.0.0.1/healthz || exit 1
