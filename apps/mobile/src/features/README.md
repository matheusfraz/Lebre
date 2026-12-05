# src/features

One folder per product domain. Every feature follows the same layout:

```
<feature>/
  api/          API calls and cache keys for this feature
  components/   Components used only by this feature
  hooks/        State and screen logic
  screens/      Full screens, imported by the routes in src/app
```

A feature does not import another feature's internals; shared code moves up to `src/components`, `src/hooks` or `packages/shared`.
