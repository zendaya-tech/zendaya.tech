#!/bin/sh
# Démarrage en production : la base est mise à jour avant que l'API ne réponde.
set -eu
node ../node_modules/prisma/build/index.js migrate deploy
node dist/import-sqlite.js
exec node dist/main.js
