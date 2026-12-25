-- An order no longer asks "when": it is just an order, or an urgent one, which must start within 24 h of being made.
ALTER TABLE "orders" ADD COLUMN "urgent_until" TIMESTAMP(3);

-- Orders asked "within 24 h" that are still inside those 24 h stay urgent.
UPDATE "orders" SET "urgent_until" = "created_at" + interval '24 hours'
WHERE "urgency" = 'WITHIN_24H'
  AND "status" NOT IN ('COMPLETED', 'CANCELLED', 'EXPIRED')
  AND "created_at" > (now() AT TIME ZONE 'UTC') - interval '24 hours';

ALTER TABLE "orders" DROP COLUMN "urgency";
DROP TYPE "Urgency";

CREATE INDEX "orders_urgent_until_idx" ON "orders"("urgent_until");
