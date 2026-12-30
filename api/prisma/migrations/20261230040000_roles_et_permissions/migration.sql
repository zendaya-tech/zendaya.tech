-- Des rôles que la console crée et change, à la place des trois rôles écrits dans le code.
CREATE TABLE "team_roles" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "about" TEXT NOT NULL DEFAULT '',
    "permissions" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_roles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "team_roles_name_key" ON "team_roles"("name");

CREATE TABLE "_Equipe" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_Equipe_AB_pkey" PRIMARY KEY ("A","B")
);
CREATE INDEX "_Equipe_B_index" ON "_Equipe"("B");
ALTER TABLE "_Equipe" ADD CONSTRAINT "_Equipe_A_fkey" FOREIGN KEY ("A") REFERENCES "team_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_Equipe" ADD CONSTRAINT "_Equipe_B_fkey" FOREIGN KEY ("B") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "users" ADD COLUMN "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Les trois rôles d'avant, avec exactement les mêmes droits, et les personnes qui les avaient.
INSERT INTO "team_roles" ("name", "about", "permissions") VALUES
    ('Support', 'Comptes, connexions et demandes d’aide', ARRAY['comptes.voir', 'comptes.deconnecter', 'aide.repondre']),
    ('Comptabilité', 'Comptes, abonnements, paiements et chiffres', ARRAY['comptes.voir', 'abonnements.gerer', 'paiements.voir', 'offres.voir', 'chiffres.voir']),
    ('Boutique', 'Articles, commandes et addons de Kora', ARRAY['boutique.gerer', 'kora.verifier']);
INSERT INTO "_Equipe" ("A", "B")
SELECT r."id", u."id" FROM "users" u
JOIN "team_roles" r ON r."name" = CASE u."role"::text WHEN 'support' THEN 'Support' WHEN 'comptable' THEN 'Comptabilité' WHEN 'boutique' THEN 'Boutique' END;

-- Il ne reste que « membre » et « administrateur ».
UPDATE "users" SET "role" = 'member' WHERE "role" NOT IN ('member', 'admin');
ALTER TYPE "role" RENAME TO "role_old";
CREATE TYPE "role" AS ENUM ('member', 'admin');
ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "users" ALTER COLUMN "role" TYPE "role" USING ("role"::text::"role");
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'member';
DROP TYPE "role_old";
