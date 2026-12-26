import { useCallback } from 'react';
import { api } from '../lib/api';
import { fmtDateTime, fmtNumber } from '../lib/format';
import type { Dashboard } from '../lib/types';
import { useLoad } from '../lib/useLoad';
import { SignupsCard } from '../components/SignupsCard';
import mascot from '../assets/mascot.png';

const ORDER_STATUS: Record<string, string> = {
  OPEN: 'Abertos',
  NEGOTIATING: 'Negociando',
  CLOSED: 'Agendados',
  COMPLETED: 'Concluídos',
  CANCELLED: 'Cancelados',
  EXPIRED: 'Vencidos',
};

export function DashboardPage({ go }: { go: (page: 'verifications' | 'reports' | 'noShows') => void }) {
  const { data, error, loading, reload } = useLoad(useCallback(() => api<Dashboard>('/admin/dashboard'), []));

  if (!data) return <p className={error ? 'error' : 'muted'}>{error || 'Carregando…'}</p>;
  const { accounts, professionals, subscriptions, pending } = data;
  const orders = Object.entries(data.ordersLast30Days).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  const ordersTotal = orders.reduce((sum, [, n]) => sum + (n ?? 0), 0);
  const hasPending = pending.verifications > 0 || pending.reports > 0 || pending.noShows > 0;

  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Painel</h1>
        <div className="row">
          <span className="muted small">Atualizado {fmtDateTime(data.generatedAt)}</span>
          <button className="ghost" onClick={() => void reload()} disabled={loading}>
            {loading ? 'Atualizando…' : 'Atualizar'}
          </button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}

      <section className="hero">
        <div>
          <h2>{hasPending ? 'Tem coisa esperando você' : 'Tudo em dia por aqui'}</h2>
          <p>
            {hasPending
              ? [
                  pending.verifications > 0 &&
                    `${fmtNumber(pending.verifications)} ${pending.verifications === 1 ? 'pedido de profissional esperando análise' : 'pedidos de profissional esperando análise'}`,
                  pending.reports > 0 && `${fmtNumber(pending.reports)} ${pending.reports === 1 ? 'denúncia aberta' : 'denúncias abertas'}`,
                  pending.noShows > 0 &&
                    `${fmtNumber(pending.noShows)} ${pending.noShows === 1 ? 'falta contestada' : 'faltas contestadas'}`,
                ]
                  .filter(Boolean)
                  .join(', ') + '.'
              : 'Nenhum pedido de profissional, denúncia ou falta contestada esperando análise.'}
          </p>
          {hasPending && (
            <div className="row wrap">
              {pending.verifications > 0 && (
                <button className="yellow" onClick={() => go('verifications')}>
                  {pending.verifications === 1 ? 'Analisar o pedido' : 'Analisar os pedidos'}
                </button>
              )}
              {pending.reports > 0 && (
                <button onClick={() => go('reports')}>{pending.reports === 1 ? 'Ver a denúncia' : 'Ver as denúncias'}</button>
              )}
              {pending.noShows > 0 && (
                <button onClick={() => go('noShows')}>{pending.noShows === 1 ? 'Ver a falta' : 'Ver as faltas'}</button>
              )}
            </div>
          )}
        </div>
        <div className="hero-art" aria-hidden="true">
          <img src={mascot} alt="" />
        </div>
      </section>

      <section className="tiles">
        <Tile
          label="Contas cadastradas"
          value={accounts.total}
          hint={`+${fmtNumber(accounts.last7Days)} em 7 dias · +${fmtNumber(accounts.last30Days)} em 30 dias`}
        />
        <Tile
          label="Profissionais ativos"
          value={professionals.active}
          hint={`${fmtNumber(professionals.availableNow)} disponíveis agora`}
        />
        <Tile label="Só clientes" value={accounts.clientsOnly} hint="contas sem perfil de profissional" />
        <Tile
          label="Perfis de profissional"
          value={accounts.professionals}
          hint={`${fmtNumber(professionals.verified)} verificados · ${fmtNumber(professionals.notVerified)} sem verificação`}
        />
      </section>
      <p className="muted small">
        Profissional ativo: verificado, com a assinatura em dia (período grátis, paga ou atrasada dentro da tolerância) e sem suspensão.
        Contas apagadas não entram em nenhum número.
      </p>

      <SignupsCard />

      <div className="grid-2">
        <section className="card">
          <h2>Assinaturas</h2>
          <dl className="kv">
            <dt>Período grátis</dt>
            <dd>{fmtNumber(subscriptions.TRIAL)}</dd>
            <dt>Pagas</dt>
            <dd>{fmtNumber(subscriptions.ACTIVE)}</dd>
            <dt>Atrasadas</dt>
            <dd>{fmtNumber(subscriptions.OVERDUE)}</dd>
            <dt>Esperando o Pix</dt>
            <dd>{fmtNumber(subscriptions.AWAITING_PAYMENT)}</dd>
            <dt>Canceladas</dt>
            <dd>{fmtNumber(subscriptions.CANCELLED)}</dd>
            <dt>Profissionais suspensos</dt>
            <dd>{fmtNumber(professionals.suspended)}</dd>
          </dl>
        </section>
        <section className="card">
          <h2>Pedidos nos últimos 30 dias</h2>
          {ordersTotal === 0 ? (
            <p className="muted">Nenhum pedido ainda.</p>
          ) : (
            <dl className="kv">
              {orders.map(([status, n]) => (
                <div key={status} className="kv-row">
                  <dt>{ORDER_STATUS[status] ?? status}</dt>
                  <dd>{fmtNumber(n)}</dd>
                </div>
              ))}
              <div className="kv-row total">
                <dt>Total</dt>
                <dd>{fmtNumber(ordersTotal)}</dd>
              </div>
            </dl>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Por cidade</h2>
        {data.byCity.length === 0 ? (
          <p className="muted">Nenhuma cidade ainda.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Cidade</th>
                  <th className="num">Contas (endereço principal)</th>
                  <th className="num">Perfis de profissional</th>
                  <th className="num">Profissionais ativos</th>
                </tr>
              </thead>
              <tbody>
                {data.byCity.map((c) => (
                  <tr key={c.city}>
                    <td>{c.city}</td>
                    <td className="num">{fmtNumber(c.accounts)}</td>
                    <td className="num">{fmtNumber(c.professionals)}</td>
                    <td className="num">{fmtNumber(c.activeProfessionals)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <span className="tile-value">{fmtNumber(value)}</span>
      <span className="tile-hint">{hint}</span>
    </div>
  );
}
