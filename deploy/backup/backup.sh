#!/bin/sh
# Chaque nuit à 3 h (Douala) : copier la base, la relire pour de vrai dans une
# base vide, la chiffrer, puis l'envoyer hors du serveur. « sauvegarde
# maintenant » le fait tout de suite. Le résultat s'écrit au journal de la console.
set -eu

note() {
  psql -q -v action="$1" -v detail="$2" <<'SQL' || true
INSERT INTO audit (actor_email, action, target, detail) VALUES ('serveur', :'action', 'base de données', :'detail');
SQL
}

once() {
  work=$(mktemp -d)
  check=zendaya_verification
  trap 'rm -rf -- "$work"; dropdb --if-exists --force "$check"' EXIT
  name="zendaya-$(date -u +%Y-%m-%d-%H%M).dump"

  pg_dump -Fc --file="$work/$name"

  # Une sauvegarde qu'on n'a jamais relue n'en est pas une.
  dropdb --if-exists --force "$check"
  createdb "$check"
  pg_restore --exit-on-error --no-owner --dbname="$check" "$work/$name"
  accounts=$(psql -d "$check" -Atc 'SELECT count(*) FROM users')

  # Seule la clé privée, gardée ailleurs, peut l'ouvrir : le serveur ne l'a pas.
  age --recipient "$BACKUP_AGE_RECIPIENT" --output "$work/$name.age" "$work/$name"
  rclone copyto "$work/$name.age" "$BACKUP_REMOTE/$name.age"
  sent=$(rclone size --json "$BACKUP_REMOTE/$name.age" | sed -E 's/.*"bytes":([0-9]+).*/\1/')
  [ "$sent" = "$(stat -c %s "$work/$name.age")" ]
  rclone delete --min-age "${BACKUP_KEEP:-30d}" --include 'zendaya-*.dump.age' "$BACKUP_REMOTE"

  note 'Sauvegarde faite' "$name, $accounts comptes relus"
  touch /tmp/derniere
  echo "Sauvegarde faite : $name.age, $accounts comptes relus."
}

if [ "${1:-}" = maintenant ]; then
  once
  exit
fi

touch /tmp/derniere
while :; do
  sleep "$(( 86400 - ($(date +%s) - 7200) % 86400 ))"
  # Un processus à part : l'échec de l'un n'arrête pas les nuits suivantes.
  "$0" maintenant || note 'Sauvegarde ratée' 'Voir : docker logs zendaya-tech-backup'
done
