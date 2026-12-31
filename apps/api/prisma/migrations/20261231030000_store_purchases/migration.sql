-- The subscription bought in the App Store or Google Play, the same on both: a month that renews, or 30 days bought once.
-- CreateEnum
CREATE TYPE "Store" AS ENUM ('APPLE', 'GOOGLE');

-- CreateEnum
CREATE TYPE "StoreProduct" AS ENUM ('MONTHLY', 'THIRTY_DAYS');

-- CreateEnum
CREATE TYPE "StorePurchaseStatus" AS ENUM ('PENDING', 'PAID', 'OVERDUE', 'ENDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "WebhookSource" AS ENUM ('ASAAS', 'APPLE', 'GOOGLE');

-- AlterEnum
ALTER TYPE "SubscriptionStatus" ADD VALUE 'PREPAID';

-- DropIndex
DROP INDEX "webhook_events_status_received_at_idx";

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "store_charge_id" TEXT,
ALTER COLUMN "asaas_payment_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "webhook_events" ADD COLUMN     "source" "WebhookSource" NOT NULL DEFAULT 'ASAAS';

-- CreateTable
CREATE TABLE "store_purchases" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "store" "Store" NOT NULL,
    "product" "StoreProduct" NOT NULL,
    "store_id" TEXT NOT NULL,
    "status" "StorePurchaseStatus" NOT NULL,
    "test" BOOLEAN NOT NULL DEFAULT false,
    "renews" BOOLEAN NOT NULL DEFAULT false,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "starts_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "overdue_since" TIMESTAMP(3),
    "checked_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "store_purchases_subscription_id_idx" ON "store_purchases"("subscription_id");

-- CreateIndex
CREATE INDEX "store_purchases_status_expires_at_idx" ON "store_purchases"("status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "store_purchases_store_store_id_key" ON "store_purchases"("store", "store_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_store_charge_id_key" ON "payments"("store_charge_id");

-- CreateIndex
CREATE INDEX "webhook_events_source_status_received_at_idx" ON "webhook_events"("source", "status", "received_at");

-- AddForeignKey
ALTER TABLE "store_purchases" ADD CONSTRAINT "store_purchases_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A charge comes from exactly one place: Asaas or a store.
ALTER TABLE "payments" ADD CONSTRAINT "payments_one_source_check"
  CHECK (("asaas_payment_id" IS NULL) <> ("store_charge_id" IS NULL));

-- Only the API reads these tables, never Supabase's public API.
ALTER TABLE "store_purchases" ENABLE ROW LEVEL SECURITY;
