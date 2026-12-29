-- La bande d'actualités de zendaya.tech, réglée dans la console.
CREATE TABLE "news" (
  "id" SERIAL PRIMARY KEY,
  "text" TEXT NOT NULL,
  "text_en" TEXT NOT NULL DEFAULT '',
  "url" TEXT NOT NULL DEFAULT '',
  "until" DATE
);
INSERT INTO "news" ("text", "text_en", "url") VALUES
  ('Zendaya Caracal s’essaie 14 jours gratuitement, sans carte.', 'Try Zendaya Caracal free for 14 days, no card needed.', '/abonnements/');

-- Les questions posées à l'IA depuis zendaya.tech : leur nombre, jamais leur texte.
ALTER TABLE "ai_settings" ADD COLUMN "site_daily" INTEGER NOT NULL DEFAULT 300;
CREATE TABLE "site_questions" (
  "day" DATE PRIMARY KEY,
  "asked" INTEGER NOT NULL,
  "tokens" BIGINT NOT NULL DEFAULT 0
);

-- Une offre entière vient de la console : son texte anglais, et celle que l'on conseille.
ALTER TABLE "plans"
  ADD COLUMN "summary_en" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "benefits_en" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "featured" BOOLEAN NOT NULL DEFAULT false;
UPDATE "plans" SET "summary_en" = 'Light and fast: your website online to get you started.', "benefits_en" = ARRAY[
  'Kora AI: 3 times more weekly usage than without a plan',
  'Kora sync: bookmarks, settings and backups on all your PCs',
  'Riizlou Starter: 100 AI credits a month',
  'Up to 5 live sites on a Riizlou address'] WHERE "slug" = 'serval';
UPDATE "plans" SET "featured" = true, "summary_en" = 'It leaps higher: twice the AI, and our team on your site.', "benefits_en" = ARRAY[
  'Everything in Serval',
  'Kora AI: 6 times more weekly usage than without a plan',
  'One edit to your site made by our team every month'] WHERE "slug" = 'caracal';
UPDATE "plans" SET "summary_en" = 'The strongest: the most AI, more room for your sites, and our replies first.', "benefits_en" = ARRAY[
  'Everything in Caracal',
  'Kora AI: 12 times more weekly usage than without a plan',
  'Riizlou Pro: 500 AI credits that roll over, instead of 100',
  'Unlimited sites and your own domain name',
  'Priority reply within 24 working hours'] WHERE "slug" = 'lion';

-- La boutique de Zendaya : ses articles, et les commandes passées sur le site.
CREATE TABLE "products" (
  "id" SERIAL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "name_en" TEXT NOT NULL DEFAULT '',
  "about" TEXT NOT NULL DEFAULT '',
  "about_en" TEXT NOT NULL DEFAULT '',
  "category" TEXT NOT NULL DEFAULT '',
  "price" INTEGER NOT NULL,
  "options" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "stock" INTEGER,
  "hidden" BOOLEAN NOT NULL DEFAULT false,
  "photo" BYTEA,
  "photo_tag" TEXT NOT NULL DEFAULT '',
  "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TYPE "purchase_status" AS ENUM ('nouvelle', 'confirmee', 'livree', 'annulee');
CREATE TABLE "purchases" (
  "id" SERIAL PRIMARY KEY,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "contact" TEXT NOT NULL,
  "place" TEXT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "lines" JSONB NOT NULL,
  "total" INTEGER NOT NULL,
  "euros" INTEGER,
  "status" "purchase_status" NOT NULL DEFAULT 'nouvelle',
  "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "purchases_key_key" ON "purchases"("key");
CREATE INDEX "purchases_status_idx" ON "purchases"("status");
