# apps/mobile

Lebre app in React Native + Expo: one codebase for Android and iPhone, with both sides (client and professional) in the same account.

- Expo Go only for quick tests; day to day, development builds.
- Store builds and updates through **EAS** (`eas.json` lives here).
- The app talks to the API for everything except sign-in (straight to Supabase Auth) and photo uploads (straight to Storage, with a URL signed by the API).

## Layout

```
src/
  app/          Routes and navigation (thin screens that compose features)
  features/     One folder per product domain
  components/   Reusable UI components (buttons, cards, inputs)
  theme/        Colors, typography, spacing
  lib/          API, Supabase, Socket.IO and push clients
  hooks/        Generic hooks (not tied to a feature)
  utils/        Pure functions (currency, distance, dates)
  config/       Environment and app constants
assets/         Images, icons and fonts bundled with the app
```

Main rule: feature code stays inside its feature. Only what more than one feature uses moves to `components/`, `hooks/` or `lib/`.

## Running

```bash
cp .env.example .env        # EXPO_PUBLIC_API_URL and the Supabase URL and anon key
pnpm --filter @lebre/mobile dev       # Expo dev server (press w for web, a for Android)
pnpm --filter @lebre/mobile typecheck
```

**Push notifications.** They need a real phone. Android needs a development build made with Firebase's `google-services.json` (put the file in this folder and add `"googleServicesFile": "./google-services.json"` to `expo.android` in `app.json`) and the Firebase service account key uploaded with `eas credentials`; Expo Go on Android has no push. iPhone builds need the paid Apple Developer account. The service account key is a secret and never goes to GitHub. When a phone cannot register, the Expo terminal shows "Push notifications are off on this phone" with the reason.

**Demo mode.** With `EXPO_PUBLIC_DEMO_MODE=true` (or while the Supabase URL is empty) the app runs on local sample data from `src/lib/demo.ts`, with no API or Supabase. Any e-mail works and the code is `123456` (also for the professional's phone confirmation). Nothing is saved.

## Screens

| Route | Screen |
| --- | --- |
| `/welcome`, `/sign-in`, `/verify` | Welcome and sign-in with a 6-digit code sent to the e-mail |
| `/home` | Home: search, categories, favorites and professionals nearby (the same for everyone), and the bell with the notifications |
| `/orders` | What I ordered as a client: my orders and the services booked from them |
| `/work` | "Trabalho" tab, only for professionals with the subscription active (or in the free trial): orders of the region, quotes sent and schedule |
| `/chats`, `/chats/[id]` | Conversations with professionals or clients |
| `/profile` | Profile, addresses, subscription, "Quero trabalhar no Lebre" |
| `/professionals`, `/professionals/[id]` | Professionals of a category, public profile |
| `/orders/new`, `/orders/[id]` | New order (open or direct), order with its quotes |
| `/bookings/[id]`, `/reviews/[bookingId]` | Job status timeline, review |
| `/addresses/new` | New address (current location or typed) |
| `/pro/become`, `/pro/quote/[orderId]`, `/pro/subscription` | Professional sign-up, send a quote, subscription |
