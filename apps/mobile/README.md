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
