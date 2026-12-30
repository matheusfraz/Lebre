-- A card registered before the identity is verified is not charged yet: its first charge waits for the approval.
ALTER TABLE "subscriptions" ADD COLUMN "charge_on_hold" BOOLEAN NOT NULL DEFAULT false;
