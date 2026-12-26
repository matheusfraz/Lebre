-- The bell on the home screen: notifications created after this moment are new. Null: the person never opened the list.
ALTER TABLE "users" ADD COLUMN "notifications_seen_at" TIMESTAMP(3);
