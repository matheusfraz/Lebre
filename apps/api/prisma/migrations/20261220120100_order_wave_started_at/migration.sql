-- The second wave of an open order counts from when its current first wave was released, not from its creation:
-- a renewed order, a direct order opened to everyone and an order reopened after a cancelled or missed service
-- get their first wave again. Existing orders start from their creation, as before.
ALTER TABLE "orders" ADD COLUMN "wave_started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "orders" SET "wave_started_at" = "created_at";
