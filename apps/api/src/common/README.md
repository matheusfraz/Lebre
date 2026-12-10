# src/common

Cross-cutting NestJS pieces: role guard, decorators (`@Public`, `@Roles`, `@CurrentUser`), shared DTOs (pagination, location) and types.

- `rate-limit/`: global request limit per user (or per IP when signed out) and `@RateLimit` / `@SkipRateLimit` for specific routes. Limits are in `config/business-rules.ts`. Counted in memory: with more than one API instance, move the counter to Redis.
- `geo/`: the cities Lebre serves (`SERVICE_AREAS` in the business rules): whether a point is inside one, and the served city with a given name.
