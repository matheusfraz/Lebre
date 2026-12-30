import { fmtLastDay } from '../lib/format';
import type { Report } from '../lib/types';

/** What came of a closed report: the punishment given from it, or none. */
export function OutcomeBadge({ report: r }: { report: Report }) {
  if (r.status === 'DISMISSED') return <span className="badge gray">Arquivada, sem problema</span>;
  const s = r.sanction;
  if (!s) return <span className="badge green">Resolvida sem punição</span>;
  return (
    <>
      {s.kind === 'BAN' && <span className="badge dark">Banido</span>}
      {s.kind === 'SUSPENSION' && <span className="badge red">Suspenso até {fmtLastDay(s.endsAt!)}</span>}
      {s.kind === 'WARNING' && <span className="badge yellow">Recebeu um aviso</span>}
      {s.liftedAt && <span className="badge gray">Desfeito depois</span>}
    </>
  );
}
