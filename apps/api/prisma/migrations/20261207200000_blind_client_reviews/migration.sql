-- Clients are rated too (stars only), and reviews are blind until both sides review or the window ends.
CREATE TYPE "ReviewAbout" AS ENUM ('PROFESSIONAL', 'CLIENT');

ALTER TABLE "bookings" ADD COLUMN "completed_at" TIMESTAMP(3);
UPDATE "bookings" SET "completed_at" = COALESCE("confirmed_by_client_at", "updated_at") WHERE "status" = 'COMPLETED';

ALTER TABLE "reviews" ADD COLUMN "about" "ReviewAbout";
ALTER TABLE "reviews" ADD COLUMN "reveal_at" TIMESTAMP(3);
UPDATE "reviews" r SET "about" = CASE WHEN r."target_id" = b."client_id" THEN 'CLIENT'::"ReviewAbout" ELSE 'PROFESSIONAL'::"ReviewAbout" END
FROM "bookings" b WHERE b."id" = r."booking_id";
-- Reviews written before this change were already public.
UPDATE "reviews" SET "reveal_at" = "created_at";
ALTER TABLE "reviews" ALTER COLUMN "about" SET NOT NULL;
ALTER TABLE "reviews" ALTER COLUMN "reveal_at" SET NOT NULL;

DROP INDEX "reviews_target_id_idx";
CREATE INDEX "reviews_target_id_about_reveal_at_idx" ON "reviews"("target_id", "about", "reveal_at");
