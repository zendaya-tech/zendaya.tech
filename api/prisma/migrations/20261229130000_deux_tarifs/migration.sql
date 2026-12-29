-- Deux tarifs : celui d'Afrique (« price », en FCFA) et l'international, en centimes d'euro. Zéro : le même qu'en Afrique.
ALTER TABLE "plans" ADD COLUMN "world" INTEGER NOT NULL DEFAULT 0;
UPDATE "plans" SET "world" = 599 WHERE "slug" = 'serval';
UPDATE "plans" SET "world" = 1199 WHERE "slug" = 'caracal';
UPDATE "plans" SET "world" = 2499 WHERE "slug" = 'lion';

-- D'où la personne a payé ; et les centimes d'euro, quand le service a encaissé des euros.
ALTER TABLE "payments" ADD COLUMN "zone" TEXT NOT NULL DEFAULT 'cfa', ADD COLUMN "euros" INTEGER;
