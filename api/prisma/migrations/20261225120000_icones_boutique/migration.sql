-- Ce que fait une application, sa couleur et son icône.
ALTER TABLE "listings" ADD COLUMN "types" TEXT[] DEFAULT ARRAY['app']::TEXT[],
ADD COLUMN "color" TEXT NOT NULL DEFAULT '',
ADD COLUMN "icon" TEXT NOT NULL DEFAULT '';
