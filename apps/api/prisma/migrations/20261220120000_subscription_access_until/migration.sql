-- A professional who cancels the subscription keeps working until the end of the month already paid.
ALTER TABLE "subscriptions" ADD COLUMN "access_until" TIMESTAMP(3);
