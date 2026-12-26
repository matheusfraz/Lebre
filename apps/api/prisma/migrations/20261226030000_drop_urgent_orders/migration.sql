-- Every order is just an order: there is no urgent one. The ones still marked go on as normal orders.
ALTER TABLE "orders" DROP COLUMN "urgent_until";
