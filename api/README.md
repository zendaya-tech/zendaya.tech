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

L'image n'est pas encore construite par la CI. Il faut `docker build -f
api/Dockerfile .`, puis dans `deploy/.env.production` : `API_IMAGE`,
`ZENDAYA_DATA_KEY` (`openssl rand -hex 32`, à garder aussi ailleurs) et le nom
`api.zendaya.tech` dirigé vers le serveur.

Pas encore fait : confirmer l'adresse e-mail, et le mot de passe oublié. Les deux
demandent un service d'envoi d'e-mails. Le tableau de bord n'est pas branché non
plus : il attend `/me` et `/auth/sign-in`.
