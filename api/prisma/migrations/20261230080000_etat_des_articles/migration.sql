-- Un article se vend, arrive bientôt, ou n'a plus de stock.
CREATE TYPE "ProductState" AS ENUM ('vente', 'bientot', 'fini');
ALTER TABLE "products" ADD COLUMN "state" "ProductState" NOT NULL DEFAULT 'vente';
