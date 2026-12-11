# infra/supabase/email-templates

HTML of the Supabase Auth e-mails, in the app's look (purple, yellow, thick black outlines, solid shadows). Both show the 6-digit code from `{{ .Token }}` and no link, since the app signs in with a code.

| File | Supabase template | Subject |
| --- | --- | --- |
| `magic-link.html` | Magic Link (sign in) | `Seu código do Lebre: {{ .Token }}` |
| `confirm-signup.html` | Confirm signup (first sign-in) | `Seu código do Lebre: {{ .Token }}` |

To update: Supabase > Authentication > Emails > Templates, pick the template, paste the subject and the whole file into "Message body", save, then send yourself a code to check.

Notes:
- The only image is the mascot, `lebre-mascot.png` (320 px, shown at 140 px). It must be uploaded to the public Storage bucket as `email/lebre-mascot.png`, which gives the URL used in the templates: `https://alqvmhisrdxrhnrpggso.supabase.co/storage/v1/object/public/public/email/lebre-mascot.png`. If it fails to load, the e-mail shows "Lebre" in its place and the rest still works. No external CSS: everything is inline, laid out with tables, so it renders in Gmail, Apple Mail and Outlook. Outlook on Windows drops the rounded corners and shadows and keeps the rest.
- `color-scheme: light only` keeps Apple Mail from darkening it. Gmail's dark mode may still invert colours; the code stays readable either way.
- "Vale por 1 hora" matches "Email OTP Expiration" (3600 s by default, in Authentication > Providers > Email). Change the text if that setting changes.
- `preview.png` shows the sign-in e-mail with a sample code.
