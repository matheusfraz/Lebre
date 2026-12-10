-- PostGIS setup that Prisma cannot express in schema.prisma.
--
-- How to use: create the first migration with
--   pnpm --filter @lebre/api exec prisma migrate dev --create-only --name init
-- then add `CREATE EXTENSION` at the top of the generated migration.sql and
-- replace the plain `location` columns with the generated
-- columns below before applying it with `prisma migrate dev`.

CREATE EXTENSION IF NOT EXISTS postgis;

-- Generated geography columns, always in sync with latitude/longitude.
-- (Professionals had a `base_location` too, until they started serving a whole city: see the service_city migration.)
ALTER TABLE "addresses" DROP COLUMN IF EXISTS "location";
ALTER TABLE "addresses"
  ADD COLUMN "location" geography(Point, 4326)
  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography) STORED;

ALTER TABLE "demand_alerts" DROP COLUMN IF EXISTS "location";
ALTER TABLE "demand_alerts"
  ADD COLUMN "location" geography(Point, 4326)
  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography) STORED;

-- Spatial indexes on the address points.
CREATE INDEX IF NOT EXISTS "addresses_location_idx" ON "addresses" USING GIST ("location");
CREATE INDEX IF NOT EXISTS "demand_alerts_location_idx" ON "demand_alerts" USING GIST ("location");

-- Business rules enforced by the database as a last line of defense.
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_stars_range" CHECK ("stars" BETWEEN 1 AND 5);
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_amount_positive" CHECK ("amount_cents" > 0);
