-- PostGIS setup that Prisma cannot express in schema.prisma.
--
-- How to use: create the first migration with
--   pnpm --filter @lebre/api exec prisma migrate dev --create-only --name init
-- then add `CREATE EXTENSION` at the top of the generated migration.sql and
-- replace the plain `location` / `base_location` columns with the generated
-- columns below before applying it with `prisma migrate dev`.

CREATE EXTENSION IF NOT EXISTS postgis;

-- Generated geography columns, always in sync with latitude/longitude.
ALTER TABLE "professional_profiles" DROP COLUMN IF EXISTS "base_location";
ALTER TABLE "professional_profiles"
  ADD COLUMN "base_location" geography(Point, 4326)
  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("base_longitude", "base_latitude"), 4326)::geography) STORED;

ALTER TABLE "addresses" DROP COLUMN IF EXISTS "location";
ALTER TABLE "addresses"
  ADD COLUMN "location" geography(Point, 4326)
  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography) STORED;

ALTER TABLE "demand_alerts" DROP COLUMN IF EXISTS "location";
ALTER TABLE "demand_alerts"
  ADD COLUMN "location" geography(Point, 4326)
  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography) STORED;

-- Spatial indexes for radius searches.
CREATE INDEX IF NOT EXISTS "professional_profiles_base_location_idx" ON "professional_profiles" USING GIST ("base_location");
CREATE INDEX IF NOT EXISTS "addresses_location_idx" ON "addresses" USING GIST ("location");
CREATE INDEX IF NOT EXISTS "demand_alerts_location_idx" ON "demand_alerts" USING GIST ("location");

-- Business rules enforced by the database as a last line of defense.
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_stars_range" CHECK ("stars" BETWEEN 1 AND 5);
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_amount_positive" CHECK ("amount_cents" > 0);
