-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "cancel_reason" TEXT,
ADD COLUMN     "cancelled_at" TIMESTAMP(3),
ADD COLUMN     "cancelled_by_id" UUID;

-- CreateIndex
CREATE INDEX "bookings_cancelled_by_id_idx" ON "bookings"("cancelled_by_id");
