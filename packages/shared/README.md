# packages/shared

Code shared by the app and the API, with no React or NestJS dependency.

```
src/
  types/        Domain types and API contracts (order, quote, professional...)
  enums/        Statuses and fixed lists (order, quote and booking status, plans)
  schemas/      Shared validation (same rules in the form and in the API)
  constants/    Business numbers: 5 quotes per order, 3 or 6 slots, 2 h waves, 4 h deadline
  utils/        Pure functions (currency, phone, CEP formatting)
```
