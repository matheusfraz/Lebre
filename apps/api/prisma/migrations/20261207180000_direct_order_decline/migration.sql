-- A professional can refuse a direct order, with a reason kept in the chat.
ALTER TYPE "MessageEvent" ADD VALUE 'ORDER_DECLINED' AFTER 'ORDER_EXPIRED';

-- Refusing frees the client at once; letting the deadline run out weighs on the response time.
ALTER TABLE "orders" ADD COLUMN "declined_at" TIMESTAMP(3);
ALTER TABLE "orders" ADD COLUMN "decline_reason" TEXT;
ALTER TABLE "orders" ADD COLUMN "deadline_missed_at" TIMESTAMP(3);

-- Direct orders that already expired before this change count as missed deadlines.
UPDATE "orders" o SET "deadline_missed_at" = o."expires_at"
WHERE o."type" = 'DIRECT' AND o."status" = 'EXPIRED' AND o."expires_at" IS NOT NULL;
