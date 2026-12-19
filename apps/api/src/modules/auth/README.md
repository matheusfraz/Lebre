# modules/auth

Global guard that verifies the Supabase JWT locally (JWKS), creates the user on first access (with the sign-in e-mail) and loads roles (client, professional, admin). `@Public()` opens a route; `@Roles()` restricts it.

The sign-in itself happens in the app with Supabase Auth: a 6-digit e-mail code, Google or Apple. A new user is created with the e-mail of the token (Google's or Apple's, an Apple relay address when the person hid theirs) and, from Google, the name in `user_metadata`; the sign-up steps still ask for name, phone and address.

- `POST /auth/apple` (`social-sign-in.service.ts`), right after a Sign in with Apple: exchanges the one-time authorization code at Apple for a refresh token, kept encrypted on the user (`appleRefreshToken`, never returned), and saves the name Apple gives on the first sign-in if the account has none. The account deletion revokes that token at Apple (App Store rule 5.1.1(v)); Apple down at that moment is logged and does not stop the deletion.
- `POST /auth/review-sign-in` (`review-account.service.ts`, public): the App Store review account. Only `REVIEW_ACCOUNT_EMAIL` with `REVIEW_ACCOUNT_PIN` (6 digits, typed as the e-mail code) gets a one-time Supabase token, without any e-mail sent; any other e-mail or a wrong PIN gets the same 401. After `REVIEW_ACCOUNT_MAX_FAILURES_PER_HOUR` wrong PINs it refuses even the right one until the hour ends. Off while the two variables are empty.
