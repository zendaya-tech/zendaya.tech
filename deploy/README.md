# Le serveur

Un `push` sur `master` construit les images, les essaie, puis les démarre sur le
VPS. Les réglages secrets restent dans `/opt/zendaya-tech/deploy/.env.production`,
jamais dans ce dépôt, qui est public.

## Sauvegarde de nuit

À 3 h (Douala), le conteneur `backup` copie la base, la relit dans une base vide,
la chiffre et l'envoie sur un stockage compatible S3 (Cloudflare R2, Backblaze B2,
Scaleway…). Les copies de plus de trente jours sont effacées. Chaque nuit laisse
une ligne au journal de la console : « Sauvegarde faite » ou « Sauvegarde ratée ».

1. **Sur votre PC**, créer la clé qui ouvre les sauvegardes, avec
   [age](https://github.com/FiloSottile/age) : `age-keygen -o zendaya-sauvegarde.txt`.
   Garder ce fichier à deux endroits, jamais sur le serveur : sans lui, rien ne se
   relit. La commande affiche la clé publique, `age1…`.
2. Chez l'hébergeur du stockage, créer un seau privé et une clé d'accès limitée à lui.
3. Sur le VPS, remplir les lignes `BACKUP_…` de `.env.production` (modèle :
   `.env.production.example`), puis relancer le déploiement.
4. Essayer tout de suite : `docker exec zendaya-tech-backup sauvegarde maintenant`.

Garder aussi `ZENDAYA_DATA_KEY` avec la clé age : elle déchiffre ce que les gens
synchronisent, et elle n'est pas dans la sauvegarde.

Pour restaurer, l'API arrêtée :

```sh
age --decrypt --identity zendaya-sauvegarde.txt zendaya-….dump.age > zendaya.dump
docker exec -i zendaya-tech-postgres pg_restore -U zendaya -d zendaya --clean --if-exists --no-owner < zendaya.dump
```

## Alerte de panne

`.github/workflows/veille.yml` interroge les cinq adresses toutes les quinze
minutes. En cas de panne, GitHub envoie un e-mail à la dernière personne qui a
modifié ce fichier, si ses notifications « Actions » sont actives. GitHub coupe ces
tâches après soixante jours sans aucun changement dans le dépôt : il prévient avant.

## Déployer sans `root`

Le déploiement se connecte avec le compte nommé par la variable GitHub `VPS_USER`,
et avec `root` tant qu'elle n'existe pas. Pour en changer, sur le VPS :

```sh
adduser --disabled-password --gecos "" deploiement
usermod -aG docker deploiement
install -d -m 700 -o deploiement -g deploiement /home/deploiement/.ssh
nano /home/deploiement/.ssh/authorized_keys   # la clé publique d'une nouvelle paire
chown -R deploiement:deploiement /home/deploiement/.ssh /opt/zendaya-tech
```

Mettre la clé privée dans le secret `VPS_SSH`, `deploiement` dans la variable
`VPS_USER`, déployer une fois, puis fermer SSH à `root` (`PermitRootLogin no`).
Ce compte pilote Docker, ce qui donne encore beaucoup de pouvoir : sa clé se garde
comme celle de `root`. Le gain est de pouvoir fermer `root` et changer cette clé seule.
