-- CreateTable
CREATE TABLE "ai_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "provider" TEXT NOT NULL DEFAULT 'deepseek',
    "free_daily" INTEGER NOT NULL DEFAULT 200000,
    "paid_daily" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ai_settings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "ai_settings" DEFAULT VALUES;

-- CreateTable
CREATE TABLE "ai_keys" (
    "provider" TEXT NOT NULL,
    "key" BYTEA NOT NULL,
    "model" TEXT NOT NULL,

    CONSTRAINT "ai_keys_pkey" PRIMARY KEY ("provider")
);

-- CreateTable
CREATE TABLE "ai_usage" (
    "user_id" INTEGER NOT NULL,
    "day" DATE NOT NULL,
    "tokens" BIGINT NOT NULL,
    "requests" INTEGER NOT NULL,

    CONSTRAINT "ai_usage_pkey" PRIMARY KEY ("user_id","day")
);

-- CreateIndex
CREATE INDEX "ai_usage_day_idx" ON "ai_usage"("day");

-- AddForeignKey
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
