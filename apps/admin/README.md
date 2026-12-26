# apps/admin

Admin website of the Lebre: requests to become a verified professional (documents + selfie), reports made in the app, missed services the professional contested, a dashboard with the numbers (accounts, active professionals, subscriptions, orders, cities) and the history of what was done here. React + Vite, talking only to the Lebre API (`/admin` routes, see `apps/api/src/modules/admin`). The mobile app has no admin screens.

## Who gets in

Four locks, all needed:

1. **E-mail code.** The site asks the API (`POST /admin/sign-in-code`), which sends it through Supabase only to an existing account that also passes 2 and 3. The screen says the same thing for any e-mail ("if this e-mail has access, the code arrives in a moment"), so it never tells who has an account; 5 tries per 15 minutes from the same place. Needs `SUPABASE_SERVICE_ROLE_KEY` in the API.
2. **`is_admin` in the database** for that account.
3. **The e-mail on `ADMIN_EMAILS`** in the API's environment. A database change alone, or a leaked `.env` alone, makes nobody admin.
4. **Authenticator app code** (Google Authenticator, Microsoft Authenticator, Authy). Set up with a QR code on the first sign-in, asked on every sign-in after that. The API refuses every admin route without it.

Also: the session lives in `sessionStorage` (ends when the tab closes), 30 minutes without use signs out, every opening of a document or chat goes to the history, the built page has a strict Content Security Policy (only this site's scripts; only the API and Supabase), and search engines are told to stay out.

## First setup

1. Supabase dashboard > Authentication > Multi-Factor: **TOTP (app authenticator) enabled** (it is by default).
2. Sign in to the app once with the e-mail you will use, so the account exists.
3. Supabase > SQL Editor: `update users set is_admin = true where email = 'your@email.com';`
4. `apps/api/.env`: `ADMIN_EMAILS=your@email.com` and add the site to `CORS_ORIGINS` (`http://localhost:5174` in development). Restart the API.
5. `apps/admin/.env` from `.env.example` (API address, Supabase URL and publishable key, the same as the app).

## Running

```powershell
pnpm install
pnpm --filter @lebre/admin dev      # http://localhost:5174
pnpm --filter @lebre/admin build    # static site in apps/admin/dist
```

## Publishing

`dist/` is a static site: Cloudflare Pages or Netlify (both read `public/_headers`, the security headers), on its own address. Then put that address in the API's `CORS_ORIGINS` in production. Lost phone: remove the factor in Supabase > Authentication > Users > (you) > MFA, and set it up again on the next sign-in.
