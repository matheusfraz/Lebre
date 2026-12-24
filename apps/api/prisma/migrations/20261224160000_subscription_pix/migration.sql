-- The subscription can be paid by Pix (a new code each month) besides the card.
CREATE TYPE "BillingMethod" AS ENUM ('CARD', 'PIX');
ALTER TYPE "SubscriptionStatus" ADD VALUE 'AWAITING_PAYMENT';

ALTER TABLE "subscriptions" ADD COLUMN "billing_method" "BillingMethod";
UPDATE "subscriptions" SET "billing_method" = 'CARD' WHERE "asaas_subscription_id" IS NOT NULL;

-- Which Asaas subscription each charge belongs to: the status comes only from the charges of the current one.
ALTER TABLE "payments" ADD COLUMN "asaas_subscription_id" TEXT;
UPDATE "payments" p SET "asaas_subscription_id" = s."asaas_subscription_id" FROM "subscriptions" s WHERE s."id" = p."subscription_id";
CREATE INDEX "payments_subscription_id_asaas_subscription_id_idx" ON "payments"("subscription_id", "asaas_subscription_id");
