-- L'historique des prix. Le prix actuel de chaque article en est la première ligne.
CREATE TABLE "price_changes" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_changes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "price_changes_product_id_at_idx" ON "price_changes"("product_id", "at");
ALTER TABLE "price_changes" ADD CONSTRAINT "price_changes_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
INSERT INTO "price_changes" ("product_id", "price", "at") SELECT "id", "price", "at" FROM "products";

-- Ce que rapporte un article vendu par un revendeur.
ALTER TABLE "products" ADD COLUMN "resale_off" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "products" ADD COLUMN "resale_cut" INTEGER NOT NULL DEFAULT 10;

ALTER TABLE "purchases" ADD COLUMN "reseller_id" INTEGER;
ALTER TABLE "purchases" ADD COLUMN "saved" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "purchases" ADD COLUMN "commission" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "purchases_reseller_id_idx" ON "purchases"("reseller_id");
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_reseller_id_fkey" FOREIGN KEY ("reseller_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Les revendeurs, leurs pièces d'identité (chiffrées) et leurs retraits.
CREATE TYPE "reseller_state" AS ENUM ('attente', 'valide', 'refuse', 'suspendu');
CREATE TABLE "resellers" (
    "user_id" INTEGER NOT NULL,
    "state" "reseller_state" NOT NULL DEFAULT 'attente',
    "code" TEXT,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "asked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),

    CONSTRAINT "resellers_pkey" PRIMARY KEY ("user_id")
);
CREATE UNIQUE INDEX "resellers_code_key" ON "resellers"("code");
CREATE INDEX "resellers_state_idx" ON "resellers"("state");
ALTER TABLE "resellers" ADD CONSTRAINT "resellers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "reseller_documents" (
    "user_id" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "content" BYTEA NOT NULL,

    CONSTRAINT "reseller_documents_pkey" PRIMARY KEY ("user_id","kind")
);
ALTER TABLE "reseller_documents" ADD CONSTRAINT "reseller_documents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "resellers"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TYPE "payout_state" AS ENUM ('demande', 'paye', 'refuse');
CREATE TABLE "payouts" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "amount" INTEGER NOT NULL,
    "phone" TEXT NOT NULL,
    "state" "payout_state" NOT NULL DEFAULT 'demande',
    "note" TEXT NOT NULL DEFAULT '',
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "payouts_user_id_idx" ON "payouts"("user_id");
CREATE INDEX "payouts_state_idx" ON "payouts"("state");
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
