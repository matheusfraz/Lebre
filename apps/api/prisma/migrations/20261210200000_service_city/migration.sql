-- Professionals serve one city (BusinessRules.SERVICE_AREAS) instead of a base point and a radius.

-- Each profile keeps the served city closest to its old base point (every base was inside one of them).
UPDATE "professional_profiles" SET "city" = CASE
  WHEN ST_Distance("base_location", ST_SetSRID(ST_MakePoint(-42.6432, -21.5297), 4326)::geography)
    <= ST_Distance("base_location", ST_SetSRID(ST_MakePoint(-43.3496, -21.7642), 4326)::geography)
  THEN 'Leopoldina' ELSE 'Juiz de Fora' END;

ALTER TABLE "professional_profiles" DROP COLUMN "base_location";
ALTER TABLE "professional_profiles" DROP COLUMN "base_latitude",
DROP COLUMN "base_longitude",
DROP COLUMN "radius_km";

CREATE INDEX "professional_profiles_city_idx" ON "professional_profiles"("city");

-- Demand alerts remember the city of the order, matched against the professional's city.
ALTER TABLE "demand_alerts" ADD COLUMN "city" TEXT;

UPDATE "demand_alerts" SET "city" = CASE
  WHEN ST_Distance("location", ST_SetSRID(ST_MakePoint(-42.6432, -21.5297), 4326)::geography)
    <= ST_Distance("location", ST_SetSRID(ST_MakePoint(-43.3496, -21.7642), 4326)::geography)
  THEN 'Leopoldina' ELSE 'Juiz de Fora' END;

-- The default address: the city on the profile. The home screen pick is only "where I am looking now".
ALTER TABLE "addresses" ADD COLUMN "is_default" BOOLEAN NOT NULL DEFAULT false;

-- Until now the profile used the first address saved: it becomes the default.
UPDATE "addresses" SET "is_default" = true
WHERE "id" IN (SELECT DISTINCT ON ("user_id") "id" FROM "addresses" ORDER BY "user_id", "created_at", "id");

-- At most one default per user (Prisma cannot express a partial index).
CREATE UNIQUE INDEX "addresses_one_default_per_user" ON "addresses"("user_id") WHERE "is_default";
