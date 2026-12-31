import { type ReactNode, useCallback, useState } from 'react';
import { AccountModal } from '../components/AccountModal';
import { Select } from '../components/Select';
import { api } from '../lib/api';
import { fmtDateTime, fmtNumber, since } from '../lib/format';
import type { FeedbackList } from '../lib/types';
import { useLoad } from '../lib/useLoad';

type Filter = 'all' | '5' | '4' | '3' | '2' | '1';
const PAGE_SIZE = 20;
const FILTERS: { value: Filter; label: ReactNode }[] = [
  { value: 'all', label: 'Todas as estrelas' },
  ...(['5', '4', '3', '2', '1'] as const).map((n) => ({ value: n, label: <StarRow value={Number(n)} /> })),
];

/** What people think of the app: stars and comments sent from Perfil > Dar feedback, newest first. */
export function FeedbackPage() {
  const [stars, setStars] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(
    useCallback(
      () => api<FeedbackList>(`/admin/feedback?page=${page}&pageSize=${PAGE_SIZE}${stars === 'all' ? '' : `&stars=${stars}`}`),
      [page, stars],
    ),
  );
  const [account, setAccount] = useState<string | null>(null);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Feedbacks</h1>
        <Select
          label="Filtrar por estrelas"
          value={stars}
          onChange={(value) => {
            setStars(value);
            setPage(1);
          }}
          options={FILTERS}
        />
      </div>
      {error && <p className="error">{error}</p>}
      {loading && !data && <p className="muted">Carregando…</p>}

      {data && data.summary.average !== null && (
        <section className="card feedback-summary">
          <div className="feedback-average">
            <strong>{data.summary.average.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</strong>
            <StarRow value={Math.round(data.summary.average)} />
            <span className="muted small">
              {fmtNumber(data.summary.count)} {data.summary.count === 1 ? 'feedback' : 'feedbacks'}
            </span>
          </div>
          <div className="feedback-bars">
            {[...data.summary.byStars].reverse().map((g) => (
              <div key={g.stars}>
                <span className="small">{g.stars} ★</span>
                <span className="feedback-bar">
                  <span style={{ width: `${(g.count / data.summary.count) * 100}%` }} />
                </span>
                <span className="small">{fmtNumber(g.count)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {data?.total === 0 && (
        <p className="empty">
          {stars === 'all' ? 'Nenhum feedback ainda.' : `Nenhum feedback com ${stars} ${stars === '1' ? 'estrela' : 'estrelas'}.`}
        </p>
      )}
      <div className="list">
        {data?.items.map((f) => (
          <article key={f.id} className="item">
            <div className="item-main grow">
              <StarRow value={f.stars} />
              {f.comment ? <p className="quote">{f.comment}</p> : <p className="muted small">Sem comentário.</p>}
              <p className="muted small">
                {f.user.name ?? 'Sem nome'} · {f.user.professional ? `Profissional em ${f.user.professional.city}` : 'Cliente'}
              </p>
            </div>
            <div className="item-side">
              <span className="muted small" title={fmtDateTime(f.createdAt)}>
                {since(f.createdAt)}
              </span>
              <button className="ghost" onClick={() => setAccount(f.user.id)}>
                Ver conta
              </button>
            </div>
          </article>
        ))}
      </div>

      {pages > 1 && (
        <div className="pager">
          <span className="muted small">{fmtNumber(data?.total ?? 0)} no total</span>
          <div className="pager-nav">
            <button className="round" onClick={() => setPage((p) => p - 1)} disabled={page <= 1 || loading} aria-label="Página anterior">
              ‹
            </button>
            <span className="small nowrap">
              {fmtNumber(page)} de {fmtNumber(pages)}
            </span>
            <button className="round" onClick={() => setPage((p) => p + 1)} disabled={page >= pages || loading} aria-label="Próxima página">
              ›
            </button>
          </div>
        </div>
      )}
      {account && <AccountModal id={account} onClose={() => setAccount(null)} onChanged={() => void reload()} />}
    </div>
  );
}

function StarRow({ value }: { value: number }) {
  return (
    <span className="stars" role="img" aria-label={`${value} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 24 24" width="20" height="20" className={n <= value ? 'on' : ''} aria-hidden="true">
          <path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z" />
        </svg>
      ))}
    </span>
  );
}
