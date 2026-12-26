-- A quote offers up to 5 days and hours instead of one, and the client picks one of them when choosing it.
CREATE TABLE "quote_starts" (
    "quote_id" UUID NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quote_starts_pkey" PRIMARY KEY ("quote_id", "start")
);
ALTER TABLE "quote_starts" ADD CONSTRAINT "quote_starts_quote_id_fkey"
  FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Only the API reads it, as with every table of the app.
ALTER TABLE "quote_starts" ENABLE ROW LEVEL SECURITY;

-- The one start of each quote so far becomes its only option.
INSERT INTO "quote_starts" ("quote_id", "start") SELECT "id", "proposed_start_date" FROM "quotes";

DROP INDEX "quotes_status_proposed_start_date_idx";
ALTER TABLE "quotes" DROP COLUMN "proposed_start_date";
CREATE INDEX "quotes_status_idx" ON "quotes"("status");

-- "Does this professional already have a service at this hour?"
CREATE INDEX "bookings_professional_id_scheduled_start_idx" ON "bookings"("professional_id", "scheduled_start");
