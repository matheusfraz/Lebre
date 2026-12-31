import { useCallback, useState } from 'react';
import { AccountModal, KIND } from '../components/AccountModal';
import { Select } from '../components/Select';
import { StandingBadge } from '../components/StandingBadge';
import { api } from '../lib/api';
import { fmtDate, fmtLastDay, initials, until } from '../lib/format';
import type { ListedSanction } from '../lib/types';
import { useLoad } from '../lib/useLoad';

type Tab = 'current' | 'suspended' | 'banned' | 'history';

const EMPTY: Record<Tab, string> = {
  current: 'Ninguém está suspenso ou banido agora.',
  suspended: 'Ninguém está suspenso agora.',
  banned: 'Ninguém está banido.',
  history: 'Nenhum aviso ou punição encerrada ainda.',
};

/** Who is suspended or banned now, and what was given before. */
export function SanctionsPage() {
  const [tab, setTab] = useState<Tab>('current');
  const { data, error, loading, reload } = useLoad(
    useCallback(() => api<{ items: ListedSanction[]; suspended: number; banned: number }>(`/admin/sanctions?show=${tab}`), [tab]),
  );
  const [open, setOpen] = useState<string | null>(null);
  const count = (n?: number) => (n === undefined ? '' : ` (${n})`);

  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Punições</h1>
        <Select
          label="Quais punições mostrar"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'current', label: 'Valendo agora' },
            { value: 'suspended', label: `Suspensos${count(data?.suspended)}` },
            { value: 'banned', label: `Banidos${count(data?.banned)}` },
            { value: 'history', label: 'Anteriores' },
          ]}
        />
      </div>
      {tab === 'history' && <p className="muted small">Avisos, suspensões que já terminaram e punições que você desfez.</p>}
      {error && <p className="error">{error}</p>}
      {loading && !data && <p className="muted">Carregando…</p>}
      {data?.items.length === 0 && <p className="empty">{EMPTY[tab]}</p>}

      <div className="list">
        {data?.items.map((s) => (
          <article key={s.id} className="item">
            <span className={`avatar ${s.user.professional ? 'pro' : ''}`} aria-hidden="true">
              {initials(s.user.name)}
            </span>
            <div className="item-main grow">
              <h3>
                {s.user.name ?? 'Sem nome'} {tab === 'history' ? <PastBadge sanction={s} /> : <StandingBadge account={s.user} />}
              </h3>
              <p className="quote small">{s.reason}</p>
              <p className="muted small">
                {s.user.professional ? 'Profissional' : 'Cliente'} · {s.kind === 'WARNING' ? 'avisado' : 'desde'} {fmtDate(s.createdAt)}
                {s.reportId && ' · veio de uma denúncia'}
                {s.kind !== 'BAN' && !s.liftedAt && (s.seenAt ? ' · já leu no app' : ' · ainda não leu no app')}
              </p>
            </div>
            <div className="item-side">
              <span className="small">
                {s.liftedAt ? (
                  <span className="muted">Desfeito em {fmtDate(s.liftedAt)}</span>
                ) : tab === 'history' ? (
                  s.endsAt && <span className="muted">Terminou em {fmtLastDay(s.endsAt)}</span>
                ) : s.endsAt ? (
                  <strong>{until(s.endsAt)}</strong>
                ) : (
                  <span className="muted">Não volta sozinho</span>
                )}
              </span>
              <button className="ghost" onClick={() => setOpen(s.user.id)}>
                {tab === 'history' ? 'Ver conta' : 'Ver ou desfazer'}
              </button>
            </div>
          </article>
        ))}
      </div>

      {open && <AccountModal id={open} onClose={() => setOpen(null)} onChanged={() => void reload()} />}
    </div>
  );
}

function PastBadge({ sanction: s }: { sanction: ListedSanction }) {
  return <span className={`badge ${s.kind === 'WARNING' && !s.liftedAt ? 'yellow' : 'gray'}`}>{KIND[s.kind]}</span>;
}
