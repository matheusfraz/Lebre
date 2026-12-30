import type { PrismaService } from '../../database/prisma.service';

type Db = Pick<PrismaService, 'accountSanction'>;

const noticeSelect = { id: true, kind: true, reason: true, endsAt: true, createdAt: true } as const;

/**
 * What the app shows a person about their own account: the suspension under way, and the warnings and suspensions they
 * have not closed yet (oldest first). One that was undone or already ended is not shown any more.
 */
export async function accountNotices(prisma: Db, userId: string) {
  const current = await prisma.accountSanction.findMany({
    where: {
      userId,
      liftedAt: null,
      OR: [
        { kind: 'WARNING', seenAt: null },
        { kind: 'SUSPENSION', endsAt: { gt: new Date() } },
      ],
    },
    orderBy: { createdAt: 'asc' },
    select: { ...noticeSelect, seenAt: true },
  });
  const suspension = current.find((s) => s.kind === 'SUSPENSION');
  return {
    suspension: suspension ? { reason: suspension.reason, endsAt: suspension.endsAt } : null,
    notices: current.filter((s) => !s.seenAt).map(({ seenAt: _, ...notice }) => notice),
  };
}

/** "Entendi" on a notice. Someone else's id, or closing it twice, changes nothing. */
export async function closeNotice(prisma: Db, userId: string, id: string): Promise<void> {
  await prisma.accountSanction.updateMany({ where: { id, userId, seenAt: null }, data: { seenAt: new Date() } });
}

/** Why the account is banned, as the admin wrote it to the person. */
export async function banReason(prisma: Db, userId: string): Promise<string | null> {
  const ban = await prisma.accountSanction.findFirst({
    where: { userId, kind: 'BAN', liftedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { reason: true },
  });
  return ban?.reason ?? null;
}
