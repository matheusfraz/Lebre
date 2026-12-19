-- Sign in with Apple: the refresh token Apple gives for the app, encrypted, so that deleting the account can
-- revoke it (App Store rule 5.1.1(v)). Only for people who signed in with Apple; erased with the account.
ALTER TABLE "users" ADD COLUMN "apple_refresh_token" TEXT;
