# API de Zendaya

Quatre groupes : `/api/browser` pour le compte Zendaya et Kora, `/api/oauth` pour
les applications externes, `/api/admin` pour la console, `/ia` pour l'IA du compte. NestJS, Prisma et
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
| `src/accounts/` | Comptes, sessions, double authentification, clés d'accès, navigateurs connus, page de connexion, rôles de l'équipe (`team.ts`) |
| `src/clients/`, `src/oauth/` | Les applications externes, et « Se connecter avec Zendaya » |
| `src/plans/`, `src/console/` | Les offres et abonnements ; la console et son journal |
| `src/payments/` | Payer, les reçus en PDF, les rappels d'échéance |
| `src/help/` | Demandes d'aide, projets reçus du site, audience sans cookie |
| `src/ai/` | L'IA du compte : les fournisseurs, les deux formats, la part de chacun |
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
| `auth/options`, `auth/forgot`, `auth/reset`, `auth/confirm-email` | Mot de passe oublié et adresse vérifiée, par un lien reçu par e-mail. Sans service d'e-mails, `options` rend `{mail: false}` et les envois répondent 503 |
| `account/email`, `account/email/verify`, `account/export` | Changer d'adresse, la vérifier, emporter ses données |
| `auth/passkey/options`, `auth/passkey` | Se connecter avec une clé d'accès (WebAuthn) |
| `account/passkeys`, `…/options`, `…/remove` ; `account/browsers` | Ses clés d'accès ; les navigateurs qui se souviennent de la personne |
| `account/phone` | Le numéro WhatsApp, facultatif |
| `account/two-factor`, `…/confirm`, `…/stop` | Double authentification. À la connexion, l'erreur porte `code: "otp"` quand il faut le champ `otp` |
| `account/apps`, `account/apps/:id` | Les applications externes autorisées, et les révoquer |
| `account/subscription`, `account/trial` | L'abonnement en cours et les offres ; quatorze jours de Caracal, une fois par compte |
| `account/payments`, `…/:id/receipt` | Payer de 1 à 12 mois (12 au prix de 10), pour une ou plusieurs personnes, et l'historique ; le reçu en PDF. Le corps porte `method` : `orange`, `mtn` ou `carte` |
| `account/notices`, `…/fresh`, `…/seen` | Les notifications : celles du compte et les messages envoyés à tous |
| `account/team`, `…/join`, `…/leave`, `…/:id` | Les places d'un abonnement à plusieurs |
| `account/referral` | Le lien de parrainage : un mois offert à chacun au premier paiement |
| `account/usage` | L'IA de Kora cette semaine, les PC synchronisés |
| `account/tickets`, `…/:id` | Les demandes d'aide |
| `sync`, `sync/:pc` | Favoris, Espaces et réglages de chaque PC |
| `backups`, `backups/:id` | Une copie par jour et par PC, les trente dernières |
| `apps/sync` | Les lignes de chaque application, d'un appareil à l'autre ou dans une équipe |
| `teams`, `teams/join`, `teams/:id/…` | Équipes, rôles, invitations, et `wait` pour être prévenu tout de suite |
| `apps`, `apps/package` | Les applications envoyées sur le téléphone |
| `shop/addons`, `shop/addons/:id` | La boutique, publique : le dossier `boutique/` et les applications acceptées |
| `shop/mine`, `shop/waiting` | Proposer une application ; la lire et l'accepter |
| `shop/addons/:id/buy`, `shop/orders/:id`, `shop/paid` | Acheter, avec CinetPay |

## L'IA du compte : `/ia/v1`

Ouverte à tout compte connecté, avec le jeton de `auth/token`. Le modèle s'appelle
`zendaya`, quel que soit celui qui répond : il se choisit dans la console, page « IA »,
avec la clé du fournisseur (DeepSeek, Kimi, GLM, MiniMax).

| Route | Ce qu'elle fait |
| --- | --- |
| `POST chat/completions` | Compatible OpenAI, en continu ou non |
| `POST messages` | Compatible Anthropic : ce que Kora utilise, pour ses outils |
| `GET models` | Un seul : `zendaya` |
| `GET usage` | `{subscribed, used, limit, resets_at, model}` pour la semaine ; `limit: null`, sans limite |

Chacun a sa part de jetons par semaine, du lundi au dimanche à l'heure de Douala : celle
de son offre (`ai_weekly`), ou celle des comptes sans abonnement, réglée page « IA ». Les
écrans parlent en crédits : un crédit vaut mille jetons. Relire ce que le fournisseur
a en cache compte dix fois moins. Au-delà, la réponse est 402, `code: "quota"`. Les
questions et les réponses passent sans être gardées ; seul le nombre de jetons l'est.

## La console : `/api/admin`

Chaque route vérifie le rôle, et chaque changement s'écrit dans le journal. Les rôles
(`support`, `comptable`, `boutique`, `admin`) et ce qu'ils ouvrent sont dans
`src/accounts/team.ts` ; une route sans `@Needs` reste à l'administrateur. La console
exige la double authentification ou une clé d'accès, y compris du propriétaire.

| Route | Ce qu'elle fait |
| --- | --- |
| `POST auth/sign-in`, `auth/passkey` | Se connecter ; refusé aux comptes ordinaires, et sans second facteur (`code: "strong"`). Rafraîchir et sortir : `/api/browser/auth/refresh` et `logout` |
| `GET me`, `GET inbox`, `GET metrics` | L'opérateur et ses droits, ce qui attend, les chiffres |
| `GET months`, `GET audience` | Douze mois ; trente jours de visites |
| `GET tickets`, `GET` et `POST tickets/:id`, `POST tickets/:id/close` | Les demandes d'aide |
| `GET leads`, `PATCH` et `DELETE leads/:id` | Les projets reçus du site |
| `GET export/users`, `export/payments`, `export/audit` | Un CSV, avec les filtres de la page. Chaque export laisse une ligne au journal |
| `GET users?q=&state=&plan=&page=`, `GET` et `PATCH users/:id` | Chercher un compte, l'ouvrir ; `{role, suspended}` |
| `DELETE users/:id/sessions` | Déconnecter ce compte partout |
| `PUT` et `DELETE users/:id/subscription` | `{plan, renews: "2027-01-25"}` ; un abonnement par compte |
| `GET` et `POST clients`, `PUT` et `DELETE clients/:id` | Les applications externes |
| `GET` et `POST plans`, `PUT plans/:slug` | Les offres. On les retire, on ne les supprime pas |
| `GET payments?status=&page=` | Les abonnements payés en ligne |
| `GET` et `PUT ai`, `PUT` et `DELETE ai/providers/:id`, `POST ai/providers/:id/try` | L'IA : le fournisseur actif et la part gratuite de la semaine ; la clé et le modèle de chacun ; essayer une clé |
| `GET shop`, `GET` et `POST shop/:id` | Les applications Kora à vérifier : lire le fichier, `{accept, note, sha256}` |
| `GET audit?q=&before=` | Le journal, cinquante lignes à la fois |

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
d'`id_token`. `email_verified` dit si l'adresse a été vérifiée. Reconnaître toujours
quelqu'un par `sub`, jamais par son adresse.

## Le reste

`GET /api/plans` donne les offres à tout le monde : zendaya.tech y lit ses prix.
`POST /api/leads` et `POST /api/visits` reçoivent ses projets et ses visites. Une visite
ne garde ni adresse ni identifiant : voir `src/help/audience.service.ts`.

`/telephone/` est la page qui ouvre les applications Kora sur un téléphone. Son
`kora.js` est une copie de `src/addons/kora.js`, dans le dépôt de Kora : recopie-le
quand il change.

**Les paiements.** La console, sous Réglages, garde les clés de CamPay, Stripe et
CinetPay (chiffrées avec `ZENDAYA_DATA_KEY`) et dit qui encaisse chaque moyen :
`src/payments/till.ts` parle à chaque service, `cash.service.ts` choisit. Les trois
préviennent à la même adresse, `/api/payments/paid`. Cet appel ne prouve rien : l'API
redemande toujours au service si le paiement est passé, et revérifie seule ceux qui
restent en attente. Un compte d'essai n'est proposé qu'à l'équipe, et ses paiements ne
comptent pas dans les revenus.

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | L'adresse de PostgreSQL |
| `ZENDAYA_DATA_KEY` | La clé de chiffrement, 64 chiffres hexadécimaux. Obligatoire en production |
| `ZENDAYA_ADMINS` | Les numéros des comptes propriétaires, `1,7` : console et boutique |
| `CINETPAY_APIKEY`, `CINETPAY_SITE_ID` | Un compte CinetPay de secours, tant qu'aucune clé n'est enregistrée dans la console |
| `SMTP_URL`, `MAIL_FROM` | Le service d'e-mails : `smtps://utilisateur:motdepasse@serveur:465`, et `Zendaya <contact@zendaya.tech>`. Celui de la console passe avant |
| `DASHBOARD_URL` | Où mènent les liens des e-mails, `https://dashboard.zendaya.tech` par défaut |
| `PUBLIC_HOST` | Où les services de paiement répondent, `https://api.zendaya.tech` par défaut |
| `ADMIN_URL`, `AUTH_URL`, `PASSKEY_DOMAIN` | Les pages où une clé d'accès est acceptée, et leur domaine, `zendaya.tech` par défaut |
| `ADMIN_SANS_CODE` | `1` : la console sans second facteur. Ignorée en production |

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
Les sauvegardes de nuit, l'alerte de panne et le compte de déploiement :
[`deploy/README.md`](../deploy/README.md).

**L'ancienne base SQLite** (`zendaya.db`, volume `zendaya-api`) est reprise au
premier démarrage, d'un seul bloc : si quelque chose échoue, rien n'est écrit et
l'API ne démarre pas. Le fichier n'est pas modifié. Revenir à l'ancienne version
reste donc possible, mais sans ce qui a été fait depuis.

Sans service d'e-mails, dans la console ou par `SMTP_URL`, rien ne part : ni vérification d'adresse, ni mot de passe oublié, ni
alerte de connexion, ni rappel d'échéance, ni réponse aux demandes d'aide.

## Essayer dans un navigateur

`npm run build`, puis `npm run essais` à la racine : les parcours de `essais/`
tournent sur les quatre applications construites, avec une base refaite à chaque fois.
