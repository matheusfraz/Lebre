# infra/supabase

Supabase configuration: sign-in providers, Storage buckets (public for profiles; private for orders, chat and documents) and the PostGIS extension. Tables are created by the Prisma migrations in `apps/api/prisma`.

- `storage-buckets.sql`: file type and size limits for both buckets (images only; 2 MB public, 5 MB private). Run it in the SQL editor after creating the buckets. The private bucket must stay private: every file in it is read through short signed links created by the API.

## Sign-in

- **E-mail (everyone):** Authentication > Providers > Email on, "Confirm email" on. The app signs in with a 6-digit code, not a link, so both the "Magic Link" and the "Confirm signup" e-mail templates must show the code and no link: put `{{ .Token }}` in them (for example "Seu código do Lebre: {{ .Token }}"). Set "Email OTP Length" to 6 in the Email provider settings (newer projects default to 8), since the app has 6 boxes. For production, set a custom SMTP sender (Supabase's own sender has a low hourly limit).
- **Phone (professionals only):** Authentication > Providers > Phone on, with an SMS provider (Twilio or similar). It is used only when a professional confirms their number before the identity verification (`updateUser({ phone })` then `verifyOtp({ type: 'phone_change' })`), so few SMS go out. Clients never get one.
- Google and Apple: later.
