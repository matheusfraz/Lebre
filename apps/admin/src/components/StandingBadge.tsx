import { fmtLastDay } from '../lib/format';

/** "Suspenso até 06/01/2027" or "Banido". Nothing for an account in good standing. */
export function StandingBadge({ account: a }: { account: { suspendedUntil: string | null; bannedAt: string | null } }) {
  if (a.bannedAt) return <span className="badge dark">Banido</span>;
  if (a.suspendedUntil) return <span className="badge red">Suspenso até {fmtLastDay(a.suspendedUntil)}</span>;
  return null;
}
