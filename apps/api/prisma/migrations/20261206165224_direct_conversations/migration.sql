-- DropForeignKey
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_order_id_fkey";

-- DropIndex
DROP INDEX "conversations_order_id_professional_id_key";

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "order_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "order_id" UUID;

-- CreateIndex
CREATE INDEX "conversations_order_id_idx" ON "conversations"("order_id");

-- CreateIndex
CREATE INDEX "conversations_professional_id_last_message_at_idx" ON "conversations"("professional_id", "last_message_at");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_client_id_professional_id_key" ON "conversations"("client_id", "professional_id");

-- CreateIndex
CREATE INDEX "messages_order_id_idx" ON "messages"("order_id");

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
