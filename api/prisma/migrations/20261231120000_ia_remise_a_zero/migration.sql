-- Ce que l'équipe a remis à zéro : retiré de la part de la semaine, gardé dans les statistiques.
ALTER TABLE "ai_usage" ADD COLUMN "forgiven" BIGINT NOT NULL DEFAULT 0;
