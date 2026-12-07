-- Every step of an order is kept in the chat between client and professional, as a system note.
CREATE TYPE "MessageEvent" AS ENUM ('QUOTE_SENT', 'QUOTE_REJECTED', 'QUOTE_WITHDRAWN', 'ORDER_EXPIRED', 'ORDER_CANCELLED', 'BOOKING_CANCELLED');
ALTER TABLE "messages" ADD COLUMN "event" "MessageEvent";

-- Why the client cancelled an order before any booking.
ALTER TABLE "orders" ADD COLUMN "cancel_reason" TEXT;
ALTER TABLE "orders" ADD COLUMN "cancelled_at" TIMESTAMP(3);
