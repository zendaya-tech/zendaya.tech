# Image de l'API. Contexte de build : la racine du monorepo.
# Rien à compiler ni à installer : Node lit le TypeScript, et l'API n'a pas
# de dépendance.
FROM node:22-alpine

ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/donnees TRUST_PROXY=1
WORKDIR /app

COPY api/package.json ./
COPY api/src/ src/
COPY api/boutique/ boutique/
COPY api/telephone/ telephone/
RUN mkdir /donnees && chown node:node /donnees

USER node
VOLUME /donnees
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --quiet --spider http://127.0.0.1:3000/healthz || exit 1

CMD ["node", "src/main.ts"]
