import { useCallback, useState } from 'react';
import { api } from '../lib/api';
import { fmtDateTime, fmtNumber } from '../lib/format';
import type { Dashboard } from '../lib/types';
import { useLoad } from '../lib/useLoad';
import { UsersTable } from '../components/UsersTable';
import mascot from '../assets/mascot.png';

const ORDER_STATUS: Record<string, string> = {
  OPEN: 'Abertos',
  NEGOTIATING: 'Negociando',
  CLOSED: 'Fechados',
  IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Concluídos',
  CANCELLED: 'Cancelados',
  EXPIRED: 'Vencidos',
};

export function DashboardPage({ go }: { go: (page: 'verifications' | 'reports') => void }) {
  const { data, error, loading, reload } = useLoad(useCallback(() => api<Dashboard>('/admin/dashboard'), []));
  const [day, setDay] = useState<string | null>(null);

  if (!data) return <p className={error ? 'error' : 'muted'}>{error || 'Carregando…'}</p>;
  const { accounts, professionals, subscriptions, pending } = data;
  const orders = Object.entries(data.ordersLast30Days).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  const ordersTotal = orders.reduce((sum, [, n]) => sum + (n ?? 0), 0);
  const hasPending = pending.verifications > 0 || pending.reports > 0;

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
                ]
                  .filter(Boolean)
                  .join(' e ') + '.'
              : 'Nenhum pedido de profissional nem denúncia esperando análise.'}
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

      <section className="card">
        <h2>Cadastros nos últimos 30 dias</h2>
        <SignupChart days={data.signupsLast30Days} selected={day} onSelect={setDay} />
        <UsersTable day={day} onClearDay={() => setDay(null)} />
      </section>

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

const dayLabel = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/**
 * New accounts per day as bars; the hovered day shows its numbers (accounts and new professional profiles).
 * Clicking a day (or Enter on it) shows its accounts in the table below; clicking it again shows all of them.
 */
function SignupChart({
  days,
  selected,
  onSelect,
}: {
  days: Dashboard['signupsLast30Days'];
  selected: string | null;
  onSelect: (day: string | null) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.accounts));
  const total = days.reduce((s, d) => s + d.accounts, 0);
  const totalPros = days.reduce((s, d) => s + d.professionals, 0);
  const W = 720;
  const H = 160;
  const step = W / days.length;
  const barW = Math.max(4, step - 4);
  const shown = hover !== null ? days[hover] : (days.find((d) => d.day === selected) ?? null);
  const toggle = (day: string) => onSelect(day === selected ? null : day);

  return (
    <div className="chart">
      <div className="chart-readout">
        {shown ? (
          <>
            <strong>{dayLabel(shown.day)}</strong>: {fmtNumber(shown.accounts)} {shown.accounts === 1 ? 'conta nova' : 'contas novas'} ·{' '}
            {fmtNumber(shown.professionals)} {shown.professionals === 1 ? 'perfil de profissional' : 'perfis de profissional'}
          </>
        ) : (
          <>
            <strong>{fmtNumber(total)}</strong> contas novas · {fmtNumber(totalPros)} perfis de profissional criados.{' '}
            <span className="muted">Cada barra mostra quantas contas foram criadas no dia. Clique numa barra para ver quem entrou.</span>
          </>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H + 22}`}
        role="group"
        aria-label={`Contas novas por dia nos últimos 30 dias, ${total} no total`}
        onMouseLeave={() => setHover(null)}
      >
        <line x1="0" x2={W} y1={H} y2={H} className="axis" />
        {days.map((d, i) => {
          const h = (d.accounts / max) * (H - 26);
          const x = i * step + (step - barW) / 2;
          return (
            <g
              key={d.day}
              className="day"
              role="button"
              tabIndex={0}
              aria-pressed={d.day === selected}
              aria-label={`${dayLabel(d.day)}: ${d.accounts} ${d.accounts === 1 ? 'conta nova' : 'contas novas'}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              onClick={() => toggle(d.day)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggle(d.day);
                }
              }}
            >
              {/* Hit area taller and wider than the bar. */}
              <rect className="hit" x={i * step} y={0} width={step} height={H} />
              {d.accounts > 0 && (
                <>
                  <path
                    className={`bar ${d.day === selected ? 'picked' : hover === i ? 'on' : ''}`}
                    d={roundedTop(x, H - h, barW, h, Math.min(4, barW / 2, h))}
                  />
                  <text className="bar-value" x={x + barW / 2} y={H - h - 6} textAnchor="middle">
                    {d.accounts}
                  </text>
                </>
              )}
              {(i % 5 === 4 || i === days.length - 1) && (
                <text
                  x={i === days.length - 1 ? W : i * step + step / 2}
                  y={H + 16}
                  textAnchor={i === days.length - 1 ? 'end' : 'middle'}
                  className="tick"
                >
                  {dayLabel(d.day)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** A bar with rounded top corners and a flat base on the axis. */
function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}
