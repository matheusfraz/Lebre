import { BusinessRules } from '../../config/business-rules';
import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../database/prisma.service';

type Side = 'professional' | 'client';
type Counts = { kept: number; broken: number };

/**
 * "96% dos serviços cumpridos": of the services that ended, how many were completed. The others are the ones this person
 * is to blame for (`blamedId`): one the other side cancelled counts nowhere. Null, and not shown, below 5 services.
 * Rounded down, so 100% means every one.
 */
export function keptPercent({ kept, broken }: Counts): number | null {
  const total = kept + broken;
  return total >= BusinessRules.KEPT_PERCENT_MIN_SERVICES ? Math.floor((kept * 100) / total) : null;
}

/** The two counts of a person as `kept` and `broken`, for a lateral join. `side` says which of their two histories. */
export function keptCountsSql(side: Side, userId: Prisma.Sql): Prisma.Sql {
  const column = side === 'professional' ? Prisma.sql`b.professional_id` : Prisma.sql`b.client_id`;
  return Prisma.sql`
    SELECT COUNT(*) FILTER (WHERE b.status = 'COMPLETED')::int AS kept, COUNT(*) FILTER (WHERE b.blamed_id = ${userId})::int AS broken
    FROM bookings b WHERE ${column} = ${userId}`;
}

export async function keptPercentOf(prisma: Pick<PrismaService, '$queryRaw'>, side: Side, userId: string): Promise<number | null> {
  const [counts] = await prisma.$queryRaw<Counts[]>`${keptCountsSql(side, Prisma.sql`${userId}::uuid`)}`;
  return keptPercent(counts);
}
