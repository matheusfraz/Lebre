-- A cancelled subscription now lasts until the end of its last paid day: access_until is midnight in Brasília (03:00 UTC)
-- at the start of the day after it, no longer noon of that day.
UPDATE "subscriptions"
SET "access_until" = date_trunc('day', "access_until" - interval '3 hours') + interval '3 hours'
WHERE "access_until" IS NOT NULL;
