# src/features

One folder per product domain. Every feature follows the same layout:

```
<feature>/
  api/          API calls and cache keys for this feature
  components/   Components used only by this feature
  hooks/        State and screen logic
  screens/      Full screens, imported by the routes in src/app
```

Features may use each other's `api/` hooks and `components/`, but never each other's `screens/`. Code used across the app moves up to `src/components`, `src/lib` or `packages/shared`.

`auth/session.tsx` holds the session provider (sign-in, current user, client or professional mode). `home/` holds the first tab, which shows the client or the professional home depending on the mode.
