import { useEffect, useState } from 'react';
import { api, errorText } from '../lib/api';
import { fmtDate, fmtNumber, fmtPhone } from '../lib/format';
import type { AdminUser, Page } from '../lib/types';
import { CopyButton } from './CopyButton';
import { Segmented } from './Segmented';

type Kind = 'all' | 'professional' | 'client';
const PAGE_SIZE = 20;

/**
 * Accounts under the sign-up chart: those of the period picked there (or of the bar clicked), newest first, with
 * the same total as the chart. Search by name or e-mail and filter by professional / client only.
 */
export function UsersTable({
  from,
  to,
  title,
  onShowPeriod,
}: {
  from: string | null;
  to: string | null;
  title: string;
  /** Shown while a bar is picked: back to the whole period. */
  onShowPeriod?: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<AdminUser> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Search while typing, once the typing stops for a moment.
  useEffect(() => {
    const timer = window.setTimeout(() => setQ(typed.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [typed]);

  // Another filter starts again on the first page.
  useEffect(() => setPage(1), [from, to, q, kind]);

  useEffect(() => {
    let current = true;
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), type: kind });
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (q) params.set('q', q);
    setLoading(true);
    api<Page<AdminUser>>(`/admin/users?${params}`)
      .then((res) => current && (setData(res), setError('')))
      .catch((e: unknown) => current && setError(errorText(e)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [from, to, q, kind, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const first = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const last = data ? Math.min(data.total, data.page * data.pageSize) : 0;

  return (
    <section className="users">
      <div className="users-bar">
        <div className="users-title">
          <h3>{title}</h3>
          {data && <span className="users-count">{fmtNumber(data.total)}</span>}
          {onShowPeriod && (
            <button className="link" onClick={onShowPeriod}>
              Ver o período todo
            </button>
          )}
        </div>
        <div className="users-filters">
          <label className="search">
            <SearchIcon />
            <input
              type="search"
              placeholder="Buscar nome ou e-mail"
              aria-label="Buscar pelo nome ou e-mail"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              maxLength={80}
            />
          </label>
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              ['all', 'Todos'],
              ['professional', 'Profissionais'],
              ['client', 'Clientes'],
            ]}
          />
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {!data && loading && <p className="muted">Carregando…</p>}
      {data && data.total === 0 && (
        <p className="users-empty">{q ? `Nenhuma conta com “${q}” nesse período.` : 'Nenhuma conta criada nesse período.'}</p>
      )}
      {data && data.total > 0 && (
        <>
          <div className={`table-scroll ${loading ? 'is-loading' : ''}`}>
            <table className="users-table">
              <thead>
                <tr>
                  <th>Conta</th>
                  <th>Telefone</th>
                  <th>Cidade</th>
                  <th>Tipo</th>
                  <th className="right">Criada em</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="who-cell">
                        <span className={`avatar ${u.professional ? 'pro' : ''}`} aria-hidden="true">
                          {initials(u.name)}
                        </span>
                        <div className="who-text">
                          <strong title={u.name ?? undefined}>{u.name ?? 'Sem nome'}</strong>
                          {u.email ? (
                            <span className="email">
                              <span title={u.email}>{u.email}</span>
                              <CopyButton text={u.email} />
                            </span>
                          ) : (
                            <span className="email muted">sem e-mail</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="nowrap">{fmtPhone(u.phone)}</td>
                    <td>{u.city ?? '—'}</td>
                    <td>
                      <KindBadge user={u} />
                    </td>
                    <td className="right">
                      <span className="date">{fmtDate(u.createdAt)}</span>
                      <span className="time">{fmtTime(u.createdAt)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="pager">
              <span className="muted small">
                {fmtNumber(first)}–{fmtNumber(last)} de {fmtNumber(data.total)}
              </span>
              <div className="pager-nav">
                <button
                  className="round"
                  onClick={() => setPage((p) => p - 1)}
                  disabled={page <= 1 || loading}
                  aria-label="Página anterior"
                >
                  ‹
                </button>
                <span className="small nowrap">
                  {fmtNumber(page)} de {fmtNumber(pages)}
                </span>
                <button
                  className="round"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= pages || loading}
                  aria-label="Próxima página"
                >
                  ›
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

const initials = (name: string | null) =>
  (name ?? '?')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || '?';

const time = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const fmtTime = (value: string) => time.format(new Date(value));

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M16.5 16.5 21 21" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function KindBadge({ user }: { user: AdminUser }) {
  const pro = user.professional;
  if (!pro) return <span className="badge gray">Cliente</span>;
  if (pro.suspended)
    return (
      <span className="badge red" title="Profissional suspenso">
        Suspenso
      </span>
    );
  return pro.verified ? (
    <span className="badge green" title="Profissional verificado">
      Profissional
    </span>
  ) : (
    <span className="badge yellow" title="Profissional que ainda não foi verificado">
      Não verificado
    </span>
  );
}
