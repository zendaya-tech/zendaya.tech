-- Les fichiers en vente. Leur contenu est sur le disque, dans FICHIERS_DIR ; ici, leur nom et leur taille.
CREATE TABLE "store_files" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "products" ADD COLUMN "file_id" TEXT REFERENCES "store_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "products_file_id_key" ON "products"("file_id");

-- Une commande peut venir d'un compte, et se payer en ligne.
CREATE TYPE "purchase_pay" AS ENUM ('sans', 'attente', 'payee', 'refusee');
ALTER TABLE "purchases"
  ADD COLUMN "user_id" INTEGER REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN "order_id" TEXT,
  ADD COLUMN "pay" "purchase_pay" NOT NULL DEFAULT 'sans',
  ADD COLUMN "method" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "provider" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "reference" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "test" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "paid_at" TIMESTAMPTZ(3);
CREATE UNIQUE INDEX "purchases_order_id_key" ON "purchases"("order_id");
CREATE INDEX "purchases_user_id_idx" ON "purchases"("user_id");
