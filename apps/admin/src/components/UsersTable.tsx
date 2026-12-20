import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '../lib/api';
import { fmtDateTime, fmtNumber, fmtPhone } from '../lib/format';
import type { AdminUser, Page } from '../lib/types';
import { Segmented } from './Segmented';

type Kind = 'all' | 'professional' | 'client';
const PAGE_SIZE = 20;

const dayLabel = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/**
 * Accounts under the sign-up chart: all of them, newest first, or only those of the day clicked on the chart.
 * Search by name or e-mail and filter by professional / client only.
 */
export function UsersTable({ day, onClearDay }: { day: string | null; onClearDay: () => void }) {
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
  useEffect(() => setPage(1), [day, q, kind]);

  useEffect(() => {
    let current = true;
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), type: kind });
    if (day) params.set('day', day);
    if (q) params.set('q', q);
    setLoading(true);
    api<Page<AdminUser>>(`/admin/users?${params}`)
      .then((res) => current && (setData(res), setError('')))
      .catch((e: unknown) => current && setError(errorText(e)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [day, q, kind, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const first = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const last = data ? Math.min(data.total, data.page * data.pageSize) : 0;

  return (
    <section className="users">
      <div className="users-head">
        <h2>{day ? `Contas criadas em ${dayLabel(day)}` : 'Todas as contas'}</h2>
        {day && (
          <button className="chip" onClick={onClearDay}>
            Ver todas as contas
          </button>
        )}
      </div>
      <div className="users-filters">
        <input
          type="search"
          placeholder="Buscar pelo nome ou e-mail"
          aria-label="Buscar pelo nome ou e-mail"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          maxLength={80}
        />
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            ['all', 'Todos'],
            ['professional', 'Profissionais'],
            ['client', 'Só clientes'],
          ]}
        />
      </div>

      {error && <p className="error">{error}</p>}
      {!data && loading && <p className="muted">Carregando…</p>}
      {data && data.total === 0 && (
        <p className="empty">
          {q ? `Nenhuma conta com “${q}”${day ? ' nesse dia' : ''}.` : day ? 'Nenhuma conta criada nesse dia.' : 'Nenhuma conta ainda.'}
        </p>
      )}
      {data && data.total > 0 && (
        <>
          <div className={`table-scroll ${loading ? 'is-loading' : ''}`}>
            <table className="users-table">
              <colgroup>
                <col />
                <col className="w-email" />
                <col className="w-phone" />
                <col className="w-city" />
                <col className="w-kind" />
                <col className="w-date" />
              </colgroup>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>E-mail</th>
                  <th>Telefone</th>
                  <th>Cidade</th>
                  <th>Tipo</th>
                  <th>Criada em</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id}>
                    <td className="cut" title={u.name ?? undefined}>
                      <strong>{u.name ?? 'Sem nome'}</strong>
                    </td>
                    <td>
                      {u.email ? (
                        <div className="cell-copy">
                          <span className="cut-text" title={u.email}>
                            {u.email}
                          </span>
                          <CopyButton text={u.email} />
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{fmtPhone(u.phone)}</td>
                    <td className="cut" title={u.city ?? undefined}>
                      {u.city ?? '—'}
                    </td>
                    <td>
                      <KindBadge user={u} />
                    </td>
                    <td>{fmtDateTime(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <span className="muted small">
              {fmtNumber(first)}–{fmtNumber(last)} de {fmtNumber(data.total)} {data.total === 1 ? 'conta' : 'contas'}
            </span>
            <div className="row">
              <button className="ghost" onClick={() => setPage((p) => p - 1)} disabled={page <= 1 || loading}>
                Anterior
              </button>
              <span className="small nowrap">
                Página {fmtNumber(page)} de {fmtNumber(pages)}
              </span>
              <button className="ghost" onClick={() => setPage((p) => p + 1)} disabled={page >= pages || loading}>
                Próxima
              </button>
            </div>
          </div>
        </>
      )}
    </section>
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

/** Copies the whole e-mail, even when the cell shows it cut, and says so for a moment. */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button className={`copy ${copied ? 'done' : ''}`} onClick={() => void copy()} aria-label={`Copiar ${text}`}>
      <span aria-live="polite">{copied ? 'Copiado' : 'Copiar'}</span>
    </button>
  );
}
