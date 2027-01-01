-- La couleur de chaque annonce, et ce qu'elle propose au bout : un lien discret ou un bouton, avec son texte.
ALTER TABLE "news" ADD COLUMN "color" TEXT NOT NULL DEFAULT '#5b32ce';
ALTER TABLE "news" ADD COLUMN "button" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "news" ADD COLUMN "label" TEXT NOT NULL DEFAULT '';
ALTER TABLE "news" ADD COLUMN "label_en" TEXT NOT NULL DEFAULT '';
