# modules/admin

Endpoints of the admin website (`apps/admin`). Who gets in: an account with `is_admin` in the database **and** its sign-in e-mail on `ADMIN_EMAILS`, in a session that passed the authenticator app code (Supabase MFA, `aal2` in the token). `RolesGuard` refuses admin routes without that code (`code: mfa_required`), except `GET /admin/session`, which the site calls right after the e-mail code to know which step is missing.

- `GET /admin/dashboard`: accounts (total, last 7 and 30 days, clients only), professionals (active = verified + subscription in good standing + not suspended), subscriptions, orders of the last 30 days, numbers by city and sign-ups per day. Deleted accounts never count.
- Verification review: `GET /admin/verifications?status=PENDING|REVIEWED` (never the file paths), `GET /admin/verifications/:id/files` (short-lived links), `POST /admin/verifications/:id/review`.
- Reports: `GET /admin/reports?status=OPEN|CLOSED` (reason code, the author's optional text, who reported whom, how many reports the person got; made from the profile menu, see `modules/safety`), `PATCH /admin/reports/:id` to close one (REVIEWED or DISMISSED, optional note).
- History: `GET /admin/actions`. `AdminActionsService` writes a line to `admin_actions` for every document opening (LGPD), review and closed report, in the same transaction as the action. Lines are never changed or deleted.
- Also: no-quote queue with WhatsApp links (`/admin/queue`) and demand by category and neighborhood (`/admin/demand`), not on the site yet.
