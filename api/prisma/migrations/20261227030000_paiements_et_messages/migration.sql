-- AlterTable
ALTER TABLE "users" ADD COLUMN     "notices_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "method" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "reference" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "method" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "reference" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "test" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "pay_keys" (
    "provider" TEXT NOT NULL,
    "keys" BYTEA NOT NULL,
    "test" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pay_keys_pkey" PRIMARY KEY ("provider")
);

-- CreateTable
CREATE TABLE "pay_routes" (
    "method" TEXT NOT NULL,
    "provider" TEXT NOT NULL,

    CONSTRAINT "pay_routes_pkey" PRIMARY KEY ("method")
);

-- CreateTable
CREATE TABLE "notices" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "title" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "path" TEXT NOT NULL DEFAULT '',
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "server" BYTEA NOT NULL,
    "from" TEXT NOT NULL,

    CONSTRAINT "mail_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notices_user_id_at_idx" ON "notices"("user_id", "at");

-- AddForeignKey
ALTER TABLE "notices" ADD CONSTRAINT "notices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Les avantages se disent sans nombre de crédits. Ceux que la console a réécrits restent tels quels.
UPDATE "plans" SET "benefits" = array_replace(array_replace(array_replace("benefits",
    'IA de Kora : 1 500 crédits par semaine, 3 fois plus que sans abonnement', 'IA de Kora : 3 fois plus d’usage chaque semaine que sans abonnement'),
    'IA de Kora : 3 000 crédits par semaine, 6 fois plus que sans abonnement', 'IA de Kora : 6 fois plus d’usage chaque semaine que sans abonnement'),
    'IA de Kora : 6 000 crédits par semaine, 12 fois plus que sans abonnement', 'IA de Kora : 12 fois plus d’usage chaque semaine que sans abonnement');
