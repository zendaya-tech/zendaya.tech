# API de Zendaya

Trois groupes : `/api/browser` pour le compte Zendaya et Kora, `/api/oauth` pour
les applications externes, `/api/admin` pour la console. NestJS, Prisma et
PostgreSQL ; Node 22.18 ou plus, et Docker pour la base de développement.

```sh
cp api/.env.example api/.env    # une seule fois
npm run db -w @zendaya/api      # PostgreSQL dans Docker, sur le port 5440
npm run dev -w @zendaya/api     # http://127.0.0.1:3003, migrations comprises
npm test -w @zendaya/api        # une base neuve par fichier d'essais
```

Pour essayer Kora avec elle : `KORA_API=http://127.0.0.1:3003`.

## Où trouver quoi

| Dossier | Ce qu'il contient |
| --- | --- |
| `prisma/schema.prisma`, `prisma/migrations/` | Les tables, et leurs changements dans l'ordre |
| `src/accounts/` | Comptes, sessions, double authentification, page de connexion |
| `src/clients/`, `src/oauth/` | Les applications externes, et « Se connecter avec Zendaya » |
| `src/plans/`, `src/console/` | Les offres et abonnements ; la console et son journal |
| `src/sync/`, `src/teams/`, `src/shop/`, `src/phone/` | Ce dont Kora a besoin |
| `src/common/`, `src/config/`, `src/prisma/` | Erreurs, validation, chiffrement, réglages, base |

Dans chaque dossier : le `controller` déclare les routes, les `dto` vérifient ce
qui arrive, le `service` fait le travail. Pour refuser, lever `Refusal(statut,
message)`. Pour changer une table : modifier `schema.prisma`, puis
`npm run migrate -w @zendaya/api -- --name ce-qui-change`, et livrer la migration
avec le code.

## Le compte et Kora : `/api/browser`

| Groupe | Ce qu'il fait |
| --- | --- |
| `auth/authorize`, `auth/token`, `auth/refresh`, `auth/logout` | Se connecter : la page de Zendaya rend un code, échangé une seule fois contre des jetons (PKCE) |
| `account`, `account/avatar`, `account/password`, `account/sessions`, `account/delete` | Profil et sécurité |
| `auth/options`, `auth/forgot`, `auth/reset`, `auth/confirm-email` | Mot de passe oublié et adresse vérifiée, par un lien reçu par e-mail. Sans `SMTP_URL`, `options` rend `{mail: false}` et les envois répondent 503 |
| `account/email`, `account/email/verify`, `account/export` | Changer d'adresse, la vérifier, emporter ses données |
| `account/two-factor`, `…/confirm`, `…/stop` | Double authentification. À la connexion, l'erreur porte `code: "otp"` quand il faut le champ `otp` |
| `account/apps`, `account/apps/:id` | Les applications externes autorisées, et les révoquer |
| `account/subscription` | L'abonnement en cours et les offres |
| `account/payments` | Payer un abonnement de 1 à 12 mois avec CinetPay, et l'historique. CinetPay répond à `/api/payments/paid` |
| `sync`, `sync/:pc` | Favoris, Espaces et réglages de chaque PC |
| `backups`, `backups/:id` | Une copie par jour et par PC, les trente dernières |
| `apps/sync` | Les lignes de chaque application, d'un appareil à l'autre ou dans une équipe |
| `teams`, `teams/join`, `teams/:id/…` | Équipes, rôles, invitations, et `wait` pour être prévenu tout de suite |
| `apps`, `apps/package` | Les applications envoyées sur le téléphone |
| `shop/addons`, `shop/addons/:id` | La boutique, publique : le dossier `boutique/` et les applications acceptées |
| `shop/mine`, `shop/waiting` | Proposer une application ; la lire et l'accepter |
| `shop/addons/:id/buy`, `shop/orders/:id`, `shop/paid` | Acheter, avec CinetPay |

## La console : `/api/admin`

Chaque route vérifie le rôle, et chaque changement s'écrit dans le journal.

| Route | Ce qu'elle fait |
| --- | --- |
| `POST auth/sign-in` | Se connecter ; refusé aux comptes ordinaires. Rafraîchir et sortir : `/api/browser/auth/refresh` et `logout` |
| `GET me`, `GET metrics` | L'opérateur, les chiffres |
| `GET users?q=&page=`, `GET` et `PATCH users/:id` | Chercher un compte, l'ouvrir ; `{admin, suspended}` |
| `DELETE users/:id/sessions` | Déconnecter ce compte partout |
| `PUT` et `DELETE users/:id/subscription` | `{plan, renews: "2027-01-25"}` ; un abonnement par compte |
| `GET` et `POST clients`, `PUT` et `DELETE clients/:id` | Les applications externes |
| `GET` et `POST plans`, `PUT plans/:slug` | Les offres. On les retire, on ne les supprime pas |
| `GET payments?page=` | Les abonnements payés en ligne |
| `GET shop`, `GET` et `POST shop/:id` | Les applications Kora à vérifier : lire le fichier, `{accept, note, sha256}` |
| `GET audit?before=` | Le journal, cinquante lignes à la fois |

**Le premier administrateur** : créer son compte, puis mettre son numéro dans
`ZENDAYA_ADMINS` et redémarrer l'API. Ce sont les propriétaires : la console ne
peut ni les suspendre ni leur retirer leurs droits. Ils nomment les autres depuis
la console. C'est un numéro et non une adresse, car toutes les adresses ne sont
pas vérifiées.

## Se connecter avec Zendaya : `/api/oauth`

OAuth 2.0, code d'autorisation avec PKCE, sans secret client. L'application se
déclare d'abord dans la console, avec ses adresses de retour exactes.

1. Envoyer la personne sur `GET /api/oauth/authorize` avec `response_type=code`,
   `client_id`, `redirect_uri`, `scope`, `state`, `code_challenge` et
   `code_challenge_method=S256`.
2. Au retour, vérifier `state`, puis `POST /api/oauth/token` en formulaire :
   `grant_type=authorization_code`, `client_id`, `code`, `redirect_uri`,
   `code_verifier`. Le jeton de rafraîchissement change à chaque usage.
3. `GET /api/oauth/userinfo` avec `Authorization: Bearer …`.

Droits : `openid` (`sub`), `profile` (`name`, `picture`), `email`. Il n'y a pas
d'`id_token`. `email_verified` vaut toujours `false` : reconnaître quelqu'un par
`sub`, jamais par son adresse.

## Le reste

`GET /api/plans` donne les offres à tout le monde : zendaya.tech y lit ses prix.

`/telephone/` est la page qui ouvre les applications Kora sur un téléphone. Son
`kora.js` est une copie de `src/addons/kora.js`, dans le dépôt de Kora : recopie-le
quand il change.

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | L'adresse de PostgreSQL |
| `ZENDAYA_DATA_KEY` | La clé de chiffrement, 64 chiffres hexadécimaux. Obligatoire en production |
| `ZENDAYA_ADMINS` | Les numéros des comptes propriétaires, `1,7` : console et boutique |
| `CINETPAY_APIKEY`, `CINETPAY_SITE_ID` | Le compte marchand. Sans elles, rien ne se vend |
| `SMTP_URL`, `MAIL_FROM` | Le service d'e-mails : `smtps://utilisateur:motdepasse@serveur:465`, et `Zendaya <contact@zendaya.tech>`. Sans lui, rien ne part |
| `DASHBOARD_URL` | Où mènent les liens des e-mails, `https://dashboard.zendaya.tech` par défaut |
| `PUBLIC_HOST` | Où CinetPay répond, `https://api.zendaya.tech` par défaut |

Les mots de passe sont hachés (scrypt), les jetons gardés en empreinte, et ce qui
est synchronisé est chiffré avec `ZENDAYA_DATA_KEY`. Cette clé est sur le
serveur : Zendaya pourrait lire ces données, et l'interface ne prétend pas le
contraire.

Ajouter un addon à la boutique : `outils\publier-addon.ps1`, dans le dépôt de Kora.

## Mettre en ligne

GitHub Actions construit et déploie l’API avec le site, le dashboard et la
console admin. Le dashboard et la console joignent l’API sur le réseau Compose interne.
Au démarrage, le conteneur applique les migrations avant de répondre.

Le VPS garde `ZENDAYA_DATA_KEY` et `POSTGRES_PASSWORD` dans
`deploy/.env.production`, et la base dans le volume `zendaya-postgres`. Le
déploiement crée chacune des deux valeurs une seule fois, avant son volume.
Sauvegarder la base et la clé, hors du dépôt : l'une ne se lit pas sans l'autre.

```sh
docker exec zendaya-tech-postgres pg_dump -U zendaya -Fc zendaya > zendaya.dump
```

**L'ancienne base SQLite** (`zendaya.db`, volume `zendaya-api`) est reprise au
premier démarrage, d'un seul bloc : si quelque chose échoue, rien n'est écrit et
l'API ne démarre pas. Le fichier n'est pas modifié. Revenir à l'ancienne version
reste donc possible, mais sans ce qui a été fait depuis.

La confirmation de l’adresse e-mail et la récupération de mot de passe
nécessitent encore un service d’envoi d’e-mails.
