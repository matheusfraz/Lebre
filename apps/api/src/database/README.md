# src/database

Prisma service (with the pg driver adapter), transaction type and the advisory lock helper used by scheduled jobs.

- `row-locks.ts`: `SELECT ... FOR UPDATE` on orders, professional profiles, bookings and webhook events, with the lock order to follow.
- `prisma-errors.ts`: recognizes a unique index violation (turned into 409 by the services).
- `PrismaService` never returns `cpfEncrypted` / `cpfHash`; only the professionals module reads them.
