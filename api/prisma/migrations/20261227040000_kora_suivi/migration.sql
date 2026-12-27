-- AlterTable
ALTER TABLE "users" ADD COLUMN     "terms_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "kora" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "kora_accounts" (
    "user_id" INTEGER NOT NULL,
    "device" TEXT NOT NULL,
    "first_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kora_accounts_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "kora_downloads" (
    "id" SERIAL NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" TEXT NOT NULL,
    "system" TEXT NOT NULL,
    "zone" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "user_id" INTEGER,

    CONSTRAINT "kora_downloads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kora_accounts_first_at_idx" ON "kora_accounts"("first_at");

-- CreateIndex
CREATE INDEX "kora_downloads_at_idx" ON "kora_downloads"("at");

-- AddForeignKey
ALTER TABLE "kora_accounts" ADD CONSTRAINT "kora_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kora_downloads" ADD CONSTRAINT "kora_downloads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Les connexions d'avant : Kora donne le nom du PC, le tableau de bord et la console signent les leurs.
UPDATE "sessions" SET "kora" = true
WHERE "client_id" IS NULL AND "device" NOT LIKE 'Tableau de bord%' AND "device" NOT IN ('la console', 'un navigateur');

INSERT INTO "kora_accounts" ("user_id", "device", "first_at", "last_at")
SELECT "user_id", (array_agg("device" ORDER BY "seen_at" DESC))[1], min("created_at"), max("seen_at")
FROM "sessions" WHERE "kora" GROUP BY "user_id";

INSERT INTO "kora_accounts" ("user_id", "device", "first_at", "last_at")
SELECT "user_id", (array_agg("name" ORDER BY "at" DESC))[1], min("at"), max("at")
FROM "devices" GROUP BY "user_id"
ON CONFLICT ("user_id") DO UPDATE SET
    "first_at" = LEAST("kora_accounts"."first_at", EXCLUDED."first_at"),
    "last_at" = GREATEST("kora_accounts"."last_at", EXCLUDED."last_at");
