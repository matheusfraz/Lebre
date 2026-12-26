-- Until when the client wants the service: the choice in days, and the last moment a quote can propose.
-- Both empty means "as soon as possible", with no last day, which is also how the orders made before stay.
ALTER TABLE "orders" ADD COLUMN "start_within_days" INTEGER, ADD COLUMN "start_by" TIMESTAMP(3);

CREATE INDEX "orders_status_start_by_idx" ON "orders"("status", "start_by");
