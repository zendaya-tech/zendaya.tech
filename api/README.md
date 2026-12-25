# API de Zendaya

Le compte Zendaya, et tout ce que Kora demande, sous `/api/browser`. Node 22.18
ou plus, aucune dépendance ; la base est un fichier SQLite.

```sh
npm run dev -w @zendaya/api     # http://127.0.0.1:3003, données dans api/donnees
npm test -w @zendaya/api
```

Pour essayer Kora avec elle : `KORA_API=http://127.0.0.1:3003`.

| Groupe | Ce qu'il fait |
| --- | --- |
| `auth/authorize`, `auth/token`, `auth/refresh`, `auth/logout` | Se connecter : la page de Zendaya rend un code, échangé une seule fois contre des jetons (PKCE) |
| `account`, `account/avatar`, `account/password`, `account/sessions`, `account/delete` | Profil et sécurité |
| `sync`, `sync/:pc` | Favoris, Espaces et réglages de chaque PC |
| `backups`, `backups/:id` | Une copie par jour et par PC, les trente dernières |
| `shop/addons`, `shop/addons/:id` | La boutique, publique : le dossier `boutique/` |

Les mots de passe sont hachés (scrypt), les jetons gardés en empreinte, et ce qui
est synchronisé est chiffré avec `ZENDAYA_DATA_KEY`. Cette clé est sur le
serveur : Zendaya pourrait lire ces données, et l'interface ne prétend pas le
contraire.

Ajouter un addon à la boutique : `outils\publier-addon.ps1`, dans le dépôt de Kora.

## Mettre en ligne

GitHub Actions construit et déploie l’API avec le site, le dashboard et la
console admin. Le dashboard joint l’API sur le réseau Compose interne.
Le VPS charge `ZENDAYA_DATA_KEY` depuis `deploy/.env.production` et conserve
le fichier SQLite dans le volume `zendaya-api`. Sauvegarder ensemble le volume
et la clé, hors du dépôt. Le déploiement crée une clé uniquement avant le
premier provisionnement du volume.

La confirmation de l’adresse e-mail et la récupération de mot de passe
nécessitent encore un service d’envoi d’e-mails.
