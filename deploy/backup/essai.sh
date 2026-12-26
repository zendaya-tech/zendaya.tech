#!/bin/sh
# Essaie l'image de sauvegarde sur une petite base : sauvegarder, déchiffrer, relire.
# Usage : essai.sh <image> <réseau Docker> <conteneur PostgreSQL>
set -eu
image=$1 network=$2 postgres=$3
docker exec -i "$postgres" psql -q -U zendaya -d zendaya <<'SQL'
CREATE TABLE users (id int); INSERT INTO users VALUES (1), (2);
CREATE TABLE audit (at timestamptz DEFAULT now(), actor_email text, action text, target text, detail text);
SQL
docker run --rm --network "$network" --entrypoint sh \
  -e PGHOST="$postgres" -e PGUSER=zendaya -e PGPASSWORD=zendaya -e PGDATABASE=zendaya \
  -e RCLONE_CONFIG_SAUVEGARDE_TYPE=local -e BACKUP_REMOTE=sauvegarde:/tmp/ailleurs "$image" -euc '
    age-keygen -o /tmp/cle 2>/dev/null
    BACKUP_AGE_RECIPIENT=$(age-keygen -y /tmp/cle) sauvegarde maintenant
    age --decrypt --identity /tmp/cle /tmp/ailleurs/zendaya-*.dump.age | pg_restore --list | grep -q "TABLE DATA public users"
    ! psql -Atc "SELECT datname FROM pg_database" | grep -q verification
    psql -Atc "SELECT action FROM audit" | grep -qx "Sauvegarde faite"'
echo "La sauvegarde se déchiffre et se relit."
