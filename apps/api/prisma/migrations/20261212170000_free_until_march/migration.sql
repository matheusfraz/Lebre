-- The free period now ends on 31/03/2027 (Brasília), and the first charge is on 01/04/2027 (decided on 12/12/2026,
-- before launch). Free periods without a card that were set to the old end (01/08/2027) move to the new one.
-- Subscriptions that already have a card in Asaas are not touched here: their charge date lives in Asaas.
UPDATE "subscriptions"
SET "trial_ends_at" = TIMESTAMP '2027-04-01 03:00:00', "updated_at" = CURRENT_TIMESTAMP
WHERE "status" = 'TRIAL' AND "asaas_subscription_id" IS NULL AND "trial_ends_at" > TIMESTAMP '2027-04-01 03:00:00';
