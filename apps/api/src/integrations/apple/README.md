# integrations/apple

`apple-auth.service.ts`: Sign in with Apple on the server. The sign-in itself goes through Supabase Auth (the app sends Apple's identity token to Supabase); this client only turns the one-time authorization code into a refresh token, kept encrypted on the user, and revokes it when the account is deleted, which the App Store requires (rule 5.1.1(v)).

Environment: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (the .p8 key with "Sign in with Apple", one line with `\n`), `APPLE_CLIENT_ID` (bundle id, `com.lebre.app`). Without them the token is not kept and nothing is revoked (a warning is logged). Faked in the tests (`test/support/fake-apple.ts`).
