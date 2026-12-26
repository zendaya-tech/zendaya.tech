-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "role" ADD VALUE 'support';
ALTER TYPE "role" ADD VALUE 'comptable';
ALTER TYPE "role" ADD VALUE 'boutique';

-- AlterTable
ALTER TABLE "ai_settings" DROP COLUMN "free_daily",
DROP COLUMN "paid_daily",
ADD COLUMN     "free_weekly" INTEGER NOT NULL DEFAULT 500000;

-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "logo" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "login_codes" ADD COLUMN     "strong" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "seats" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "ai_weekly" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "strong" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "reminded" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "seats" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "trial" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "known_devices" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "phone" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "referral_at" TIMESTAMPTZ(3),
ADD COLUMN     "referral_code" TEXT,
ADD COLUMN     "referred_by" INTEGER,
ADD COLUMN     "trial_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "browser_logins" (
    "browser" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "until" TIMESTAMPTZ(3),
    "trust_until" TIMESTAMPTZ(3),

    CONSTRAINT "browser_logins_pkey" PRIMARY KEY ("browser","user_id")
);

-- CreateTable
CREATE TABLE "passkeys" (
    "id" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "public_key" BYTEA NOT NULL,
    "counter" BIGINT NOT NULL,
    "transports" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "used_at" TIMESTAMPTZ(3),

    CONSTRAINT "passkeys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seats" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "code" TEXT,
    "user_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "joined_at" TIMESTAMPTZ(3),

    CONSTRAINT "seats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "subject" TEXT NOT NULL,
    "waiting" BOOLEAN NOT NULL DEFAULT true,
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_messages" (
    "id" SERIAL NOT NULL,
    "ticket_id" INTEGER NOT NULL,
    "team" BOOLEAN NOT NULL,
    "text" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "need" TEXT NOT NULL,
    "budget" TEXT NOT NULL,
    "deadline" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "done_at" TIMESTAMPTZ(3),

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visits" (
    "day" DATE NOT NULL,
    "path" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "views" INTEGER NOT NULL,
    "visitors" INTEGER NOT NULL,

    CONSTRAINT "visits_pkey" PRIMARY KEY ("day","path","source")
);

-- CreateIndex
CREATE INDEX "browser_logins_user_id_idx" ON "browser_logins"("user_id");

-- CreateIndex
CREATE INDEX "passkeys_user_id_idx" ON "passkeys"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "seats_code_key" ON "seats"("code");

-- CreateIndex
CREATE UNIQUE INDEX "seats_user_id_key" ON "seats"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "seats_owner_id_email_key" ON "seats"("owner_id", "email");

-- CreateIndex
CREATE INDEX "tickets_user_id_idx" ON "tickets"("user_id");

-- CreateIndex
CREATE INDEX "tickets_updated_at_idx" ON "tickets"("updated_at");

-- CreateIndex
CREATE INDEX "ticket_messages_ticket_id_idx" ON "ticket_messages"("ticket_id");

-- CreateIndex
CREATE INDEX "leads_at_idx" ON "leads"("at");

-- CreateIndex
CREATE UNIQUE INDEX "users_referral_code_key" ON "users"("referral_code");

-- CreateIndex
CREATE INDEX "users_referred_by_idx" ON "users"("referred_by");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_referred_by_fkey" FOREIGN KEY ("referred_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "browser_logins" ADD CONSTRAINT "browser_logins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passkeys" ADD CONSTRAINT "passkeys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seats" ADD CONSTRAINT "seats_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seats" ADD CONSTRAINT "seats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Les avantages : l'IA et la synchronisation de Kora, plus rien de Forge.
-- Un crédit vaut mille jetons ; sans abonnement, 500 crédits par semaine.
UPDATE "plans" SET "ai_weekly" = 1500000, "benefits" = ARRAY[
    'IA de Kora : 1 500 crédits par semaine, 3 fois plus que sans abonnement',
    'Synchronisation de Kora : favoris, réglages et sauvegardes sur tous vos PC',
    'Riizlou Starter : 100 crédits IA par mois',
    'Jusqu’à 5 sites en ligne sur une adresse Riizlou'] WHERE "slug" = 'serval';
UPDATE "plans" SET "ai_weekly" = 3000000, "summary" = 'Il saute plus haut : deux fois plus d’IA, et notre équipe sur votre site.', "benefits" = ARRAY[
    'Tout ce que contient Serval',
    'IA de Kora : 3 000 crédits par semaine, 6 fois plus que sans abonnement',
    'Une retouche de votre site faite par notre équipe chaque mois'] WHERE "slug" = 'caracal';
UPDATE "plans" SET "ai_weekly" = 6000000, "summary" = 'Le plus fort : le plus d’IA, plus de place pour vos sites, et nos réponses en premier.', "benefits" = ARRAY[
    'Tout ce que contient Caracal',
    'IA de Kora : 6 000 crédits par semaine, 12 fois plus que sans abonnement',
    'Riizlou Pro : 500 crédits IA reportables à la place de 100',
    'Sites illimités et votre propre nom de domaine',
    'Réponse prioritaire sous 24 h ouvrées'] WHERE "slug" = 'lion';
