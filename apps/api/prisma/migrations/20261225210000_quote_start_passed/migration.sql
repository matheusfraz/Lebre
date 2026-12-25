-- A quote whose proposed start passed without an answer can no longer be accepted: the professional may send another time.
ALTER TYPE "QuoteStatus" ADD VALUE 'EXPIRED';

CREATE INDEX "quotes_status_proposed_start_date_idx" ON "quotes"("status", "proposed_start_date");
