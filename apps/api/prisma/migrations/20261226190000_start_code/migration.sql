-- The client has a 4-digit code and the professional types it on arrival: that is what starts a service.
ALTER TABLE "bookings" ADD COLUMN "started_at" TIMESTAMP(3), ADD COLUMN "blamed_id" UUID;

CREATE TABLE "booking_codes" (
    "booking_id" UUID NOT NULL,
    "code" CHAR(4) NOT NULL,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),

    CONSTRAINT "booking_codes_pkey" PRIMARY KEY ("booking_id")
);
ALTER TABLE "booking_codes" ADD CONSTRAINT "booking_codes_booking_id_fkey"
  FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Only the API reads the codes: a signed-in professional must not find one through Supabase's own API.
ALTER TABLE "booking_codes" ENABLE ROW LEVEL SECURITY;

-- Services whose time came before the code existed are taken as under way; the others get a code.
UPDATE "bookings" SET "started_at" = "scheduled_start"
  WHERE "status" = 'SCHEDULED' AND ("scheduled_start" <= (now() AT TIME ZONE 'UTC') OR "completed_by_pro_at" IS NOT NULL OR "not_done_at" IS NOT NULL);
UPDATE "bookings" SET "started_at" = "scheduled_start" WHERE "status" = 'COMPLETED';
INSERT INTO "booking_codes" ("booking_id", "code")
  SELECT "id", lpad(floor(random() * 10000)::int::text, 4, '0') FROM "bookings" WHERE "status" = 'SCHEDULED' AND "started_at" IS NULL;

-- Whose percentage each service that did not happen lowers: who cancelled, or the professional who did not come
-- (unless the admin decided they did).
UPDATE "bookings" SET "blamed_id" = "cancelled_by_id" WHERE "status" = 'CANCELLED';
UPDATE "bookings" b SET "blamed_id" = b."professional_id"
  WHERE b."status" = 'NO_SHOW'
    AND NOT EXISTS (SELECT 1 FROM "incidents" i WHERE i."booking_id" = b."id" AND i."type" = 'NO_SHOW' AND i."status" = 'DISMISSED');

-- No more reports of no-shows, answers to them or suspensions: only the percentage.
DROP TABLE "incidents";
DROP TYPE "IncidentType";
DROP TYPE "IncidentStatus";
ALTER TABLE "professional_profiles" DROP COLUMN "suspended_until";

-- Stars show at once. Only a professional who reviews before the client answers waits for the service to be completed.
ALTER TABLE "reviews" ALTER COLUMN "reveal_at" DROP NOT NULL;
UPDATE "reviews" SET "reveal_at" = (now() AT TIME ZONE 'UTC') WHERE "reveal_at" > (now() AT TIME ZONE 'UTC');

-- The client reopens an order as many times as needed.
ALTER TABLE "orders" DROP COLUMN "renewed";
