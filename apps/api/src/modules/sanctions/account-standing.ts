import { Prisma } from '../../generated/prisma/client.js';

/**
 * Whether an account is suspended or banned now, in the forms the modules need. A suspension ends by itself: every
 * check compares its end with the clock, so no job has to give the account back.
 */
export interface AccountStanding {
  suspendedUntil: Date | null;
  bannedAt: Date | null;
}

export const standingFields = { suspendedUntil: true, bannedAt: true } as const;

export const isSuspended = (user: Pick<AccountStanding, 'suspendedUntil'>): boolean =>
  !!user.suspendedUntil && user.suspendedUntil > new Date();

/** Neither suspended nor banned. */
export const inGoodStanding = (user: AccountStanding): boolean => !user.bannedAt && !isSuspended(user);

/** Prisma filter for the same. A function: the clock is read on each use. */
export const goodStanding = (): Prisma.UserWhereInput => ({
  bannedAt: null,
  OR: [{ suspendedUntil: null }, { suspendedUntil: { lte: new Date() } }],
});

/** Raw SQL condition for the same, on a user id (a column). The dates are stored in UTC without a time zone. */
export const inGoodStandingSql = (userId: Prisma.Sql) => Prisma.sql`NOT EXISTS (
  SELECT 1 FROM users su
  WHERE su.id = ${userId} AND (su.banned_at IS NOT NULL OR su.suspended_until > (now() AT TIME ZONE 'UTC'))
)`;

/** "06/01": the last day of a suspension, in Brasília. `endsAt` is the midnight after it. */
export const lastDayLabel = (endsAt: Date): string =>
  new Date(endsAt.getTime() - 1).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
