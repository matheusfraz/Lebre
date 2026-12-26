-- A service has two steps: booked and completed. "Start" is gone: what was under way goes back to booked.
UPDATE "bookings" SET "status" = 'SCHEDULED' WHERE "status" = 'IN_PROGRESS';
UPDATE "orders" SET "status" = 'CLOSED' WHERE "status" = 'IN_PROGRESS';

ALTER TYPE "BookingStatus" RENAME TO "BookingStatus_old";
CREATE TYPE "BookingStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'NO_SHOW', 'CANCELLED');
ALTER TABLE "bookings" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "bookings" ALTER COLUMN "status" TYPE "BookingStatus" USING ("status"::text::"BookingStatus");
ALTER TABLE "bookings" ALTER COLUMN "status" SET DEFAULT 'SCHEDULED';
DROP TYPE "BookingStatus_old";

ALTER TYPE "OrderStatus" RENAME TO "OrderStatus_old";
CREATE TYPE "OrderStatus" AS ENUM ('OPEN', 'NEGOTIATING', 'CLOSED', 'COMPLETED', 'CANCELLED', 'EXPIRED');
ALTER TABLE "orders" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "orders" ALTER COLUMN "status" TYPE "OrderStatus" USING ("status"::text::"OrderStatus");
ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'OPEN';
DROP TYPE "OrderStatus_old";

-- The client can answer once that the service is not finished yet.
ALTER TABLE "bookings" DROP COLUMN "started_at", ADD COLUMN "not_done_at" TIMESTAMP(3);

-- The professional can contest a no-show, and the admin panel decides. The ones reported before already counted.
CREATE TYPE "IncidentStatus" AS ENUM ('OPEN', 'CONTESTED', 'CONFIRMED', 'DISMISSED');
ALTER TABLE "incidents"
  ADD COLUMN "status" "IncidentStatus" NOT NULL DEFAULT 'CONFIRMED',
  ADD COLUMN "contested_at" TIMESTAMP(3),
  ADD COLUMN "reviewer_id" UUID,
  ADD COLUMN "reviewed_at" TIMESTAMP(3),
  ADD COLUMN "resolution_note" TEXT;
ALTER TABLE "incidents" ALTER COLUMN "status" DROP DEFAULT;
CREATE INDEX "incidents_type_status_idx" ON "incidents"("type", "status");
