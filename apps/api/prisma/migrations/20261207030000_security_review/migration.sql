-- Security review (07/12): webhook idempotency, CPF lookup hash, activation lock, one incident per booking and type.

-- AlterEnum
ALTER TYPE "PaymentStatus" ADD VALUE 'DELETED';
ALTER TYPE "PaymentStatus" ADD VALUE 'CHARGEBACK';

-- CreateEnum
CREATE TYPE "WebhookEventStatus" AS ENUM ('PENDING', 'DONE', 'FAILED');

-- AlterTable
ALTER TABLE "professional_profiles" ADD COLUMN "cpf_hash" TEXT;

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN "activation_started_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "WebhookEventStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "webhook_events_status_received_at_idx" ON "webhook_events"("status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "professional_profiles_cpf_hash_key" ON "professional_profiles"("cpf_hash");

-- Keep only the first incident of each type per booking before adding the unique index.
DELETE FROM "incidents" a USING "incidents" b
WHERE a."booking_id" = b."booking_id" AND a."type" = b."type" AND (a."created_at", a."id") > (b."created_at", b."id");

-- CreateIndex
CREATE UNIQUE INDEX "incidents_booking_id_type_key" ON "incidents"("booking_id", "type");
