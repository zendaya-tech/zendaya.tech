-- Donne le rôle d'administrateur à un compte, une seule fois, et l'écrit au journal.
-- Le dépôt est public : le compte est désigné par l'empreinte SHA-256 de son adresse.
-- Un compte créé après cette date est refusé : les adresses ne sont pas toutes vérifiées,
-- quelqu'un pourrait sinon prendre celle-ci avant la mise en ligne.
-- Si le compte n'existe pas, il ne se passe rien.
WITH "nomme" AS (
    UPDATE "users" SET "role" = 'admin'
    WHERE encode(sha256(convert_to("email", 'UTF8')), 'hex') = 'd94835fdb5a363a614afeee0f5627832f5f37b0f2341dff6971b417a14089699'
      AND "created_at" < '2026-12-27T18:00:51Z'
      AND "suspended_at" IS NULL
      AND "role" <> 'admin'
    RETURNING "email"
)
INSERT INTO "audit" ("actor_email", "action", "target", "detail")
SELECT 'mise en ligne', 'Rôle changé', "email", 'Administrateur, par migration' FROM "nomme";
