import { Prisma } from '../../generated/prisma/client.js';
import type { Tx } from '../../database/prisma.service';

/**
 * Checks shared by every module that has to respect a block. A block works both ways, whoever made it,
 * so each check looks at the two directions.
 */

/** Whether either of the two blocked the other. */
export async function isBlockedBetween(tx: Tx, a: string, b: string): Promise<boolean> {
  const count = await tx.block.count({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
  });
  return count > 0;
}

/** Whether `blockerId` blocked `blockedId` (one direction only: "I blocked this person"). */
export async function hasBlocked(tx: Tx, blockerId: string, blockedId: string): Promise<boolean> {
  return (await tx.block.count({ where: { blockerId, blockedId } })) > 0;
}

/** Prisma filter for a user who has no block with `userId`, in either direction. */
export const notBlockedWith = (userId: string): Prisma.UserWhereInput => ({
  blocksMade: { none: { blockedId: userId } },
  blocksReceived: { none: { blockerId: userId } },
});

/** Prisma filter for a user `userId` did not block: people I blocked disappear for me (one direction only). */
export const notBlockedBy = (userId: string): Prisma.UserWhereInput => ({ blocksReceived: { none: { blockerId: userId } } });

/** Raw SQL condition: `userId` did not block `other` (a column): people I blocked disappear for me (one direction only). */
export const notBlockedBySql = (userId: string, other: Prisma.Sql) =>
  Prisma.sql`NOT EXISTS (SELECT 1 FROM blocks bl WHERE bl.blocker_id = ${userId}::uuid AND bl.blocked_id = ${other})`;

/** Raw SQL condition: no block between the two users, given as SQL (a column or a parameter). */
export const notBlockedSql = (a: Prisma.Sql, b: Prisma.Sql) => Prisma.sql`NOT EXISTS (
  SELECT 1 FROM blocks bl
  WHERE (bl.blocker_id = ${a} AND bl.blocked_id = ${b}) OR (bl.blocker_id = ${b} AND bl.blocked_id = ${a})
)`;
