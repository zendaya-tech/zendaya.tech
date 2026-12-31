-- Un compte ouvert dans le tableau de bord se propose aussi sur la page de connexion, tant que cette session vit.
ALTER TABLE "browser_logins" ADD COLUMN "session_id" INTEGER;
CREATE INDEX "browser_logins_session_id_idx" ON "browser_logins"("session_id");
ALTER TABLE "browser_logins" ADD CONSTRAINT "browser_logins_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ce que l'IA a répondu, heure par heure, sans dire à qui.
CREATE TABLE "ai_hours" (
    "hour" TIMESTAMPTZ(3) NOT NULL,
    "source" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "tokens" BIGINT NOT NULL,
    "requests" INTEGER NOT NULL,

    CONSTRAINT "ai_hours_pkey" PRIMARY KEY ("hour","source","model")
);
