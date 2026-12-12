-- Card shown in the app (brand and last 4 digits only), and the free period fixed until 31/07/2027.
-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "card_brand" TEXT,
ADD COLUMN     "card_last4" CHAR(4);

-- The terms give every professional the free period up to 31/07/2027 (Brasília): subscriptions still in
-- their free period that would end earlier move to the start of 01/08/2027. None is ever shortened, and
-- one already registered with Asaas is left alone (Asaas keeps its own first charge date).
UPDATE "subscriptions"
SET "trial_ends_at" = TIMESTAMP '2027-08-01 03:00:00', "updated_at" = CURRENT_TIMESTAMP
WHERE "status" = 'TRIAL' AND "asaas_subscription_id" IS NULL AND "trial_ends_at" < TIMESTAMP '2027-08-01 03:00:00';
