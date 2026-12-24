import { useEffect, useState } from 'react';
import { api, errorText } from '../lib/api';
import { fmtNumber } from '../lib/format';
import type { SignupRange, Signups } from '../lib/types';
import { Segmented } from './Segmented';
import { UsersTable } from './UsersTable';

type Bucket = Signups['buckets'][number];
type Unit = Signups['unit'];

const RANGES: [SignupRange, string][] = [
  ['7d', '7 dias'],
  ['30d', '30 dias'],
  ['12m', '12 meses'],
  ['all', 'Tudo'],
];
const TITLES: Record<SignupRange, string> = {
  '7d': 'Cadastros nos últimos 7 dias',
  '30d': 'Cadastros nos últimos 30 dias',
  '12m': 'Cadastros nos últimos 12 meses',
  all: 'Todos os cadastros',
};
const LIST_TITLES: Record<SignupRange, string> = {
  '7d': 'Contas dos últimos 7 dias',
  '30d': 'Contas dos últimos 30 dias',
  '12m': 'Contas dos últimos 12 meses',
  all: 'Todas as contas',
};
const PER: Record<Unit, string> = { day: 'no dia', month: 'no mês', year: 'no ano' };
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** Short label under a bar: 18/12, dez/26 or 2026. */
function tickLabel(start: string, unit: Unit) {
  if (unit === 'day') return `${start.slice(8, 10)}/${start.slice(5, 7)}`;
  if (unit === 'month') return `${MONTHS[Number(start.slice(5, 7)) - 1]}/${start.slice(2, 4)}`;
  return start.slice(0, 4);
}

/** Full name of a bar's period: 18/12/2026, dezembro de 2026 or 2026. */
function longLabel(start: string, unit: Unit) {
  if (unit === 'day') return start.split('-').reverse().join('/');
  if (unit === 'month') return `${MONTH_NAMES[Number(start.slice(5, 7)) - 1]} de ${start.slice(0, 4)}`;
  return start.slice(0, 4);
}

/** Last day a bar covers (never after today). */
function bucketEnd(start: string, unit: Unit, today: string) {
  let end = start;
  if (unit === 'month') {
    const [y, m] = start.split('-').map(Number);
    end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  }
  if (unit === 'year') end = `${start.slice(0, 4)}-12-31`;
  return end < today ? end : today;
}

/**
 * Sign-ups of a period (7 or 30 days per day, 12 months per month, everything per month or year), summed by the
 * API, and the accounts of the same period below. Clicking a bar narrows the list to that day, month or year.
 */
export function SignupsCard() {
  const [range, setRange] = useState<SignupRange>('30d');
  const [data, setData] = useState<Signups | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setPicked(null);
    api<Signups>(`/admin/signups?range=${range}`)
      .then((res) => current && (setData(res), setError('')))
      .catch((e: unknown) => current && setError(errorText(e)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [range]);

  const shown = data?.range === range ? data : null;
  const pickedBucket = shown && picked ? shown.buckets.find((b) => b.start === picked) : undefined;
  const listFrom = shown ? (pickedBucket ? pickedBucket.start : shown.from) : null;
  const listTo = shown ? (pickedBucket ? bucketEnd(pickedBucket.start, shown.unit, shown.to) : shown.to) : null;

  return (
    <section className="card">
      <div className="signups-head">
        <h2>{TITLES[range]}</h2>
        <Segmented value={range} onChange={setRange} options={RANGES} />
      </div>
      {error && <p className="error">{error}</p>}
      {!data && loading && <p className="muted">Carregando…</p>}
      {data && (
        <div className={loading ? 'is-loading' : ''}>
          <SignupChart data={data} selected={picked} onSelect={setPicked} />
        </div>
      )}
      {shown && (
        <UsersTable
          key={range}
          from={listFrom}
          to={listTo}
          title={pickedBucket ? `Contas criadas em ${longLabel(pickedBucket.start, shown.unit)}` : LIST_TITLES[range]}
          onShowPeriod={pickedBucket ? () => setPicked(null) : undefined}
        />
      )}
    </section>
  );
}

/** One bar per day, month or year with its count on top. The hovered or picked bar shows its numbers. */
function SignupChart({ data, selected, onSelect }: { data: Signups; selected: string | null; onSelect: (start: string | null) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const { buckets, unit, total } = data;
  const n = Math.max(1, buckets.length);
  const max = Math.max(1, ...buckets.map((b) => b.accounts));
  const W = 720;
  const H = 160;
  const step = W / n;
  const barW = Math.min(48, Math.max(4, step - 4));
  const shown: Bucket | null = hover !== null ? (buckets[hover] ?? null) : (buckets.find((b) => b.start === selected) ?? null);
  const toggle = (start: string) => onSelect(start === selected ? null : start);
  const everyTick = n <= 12;

  return (
    <div className="chart">
      <div className="chart-readout">
        {shown ? (
          <>
            <strong>{longLabel(shown.start, unit)}</strong>: {fmtNumber(shown.accounts)}{' '}
            {shown.accounts === 1 ? 'conta nova' : 'contas novas'} · {fmtNumber(shown.professionals)}{' '}
            {shown.professionals === 1 ? 'perfil de profissional' : 'perfis de profissional'}
          </>
        ) : (
          <>
            <strong>{fmtNumber(total.accounts)}</strong> {total.accounts === 1 ? 'conta nova' : 'contas novas'} ·{' '}
            {fmtNumber(total.professionals)}{' '}
            {total.professionals === 1 ? 'perfil de profissional criado' : 'perfis de profissional criados'}
          </>
        )}
      </div>
      <p className="chart-hint muted small">
        Cada barra mostra quantas contas foram criadas {PER[unit]}. Clique numa barra para ver quem entrou.
      </p>
      <svg
        viewBox={`0 0 ${W} ${H + 22}`}
        role="group"
        aria-label={`Contas novas, ${total.accounts} no total`}
        onMouseLeave={() => setHover(null)}
      >
        <line x1="0" x2={W} y1={H} y2={H} className="axis" />
        {buckets.map((b, i) => {
          const h = (b.accounts / max) * (H - 26);
          const x = i * step + (step - barW) / 2;
          const last = i === buckets.length - 1;
          return (
            <g
              key={b.start}
              className="day"
              role="button"
              tabIndex={0}
              aria-pressed={b.start === selected}
              aria-label={`${longLabel(b.start, unit)}: ${b.accounts} ${b.accounts === 1 ? 'conta nova' : 'contas novas'}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              onClick={() => toggle(b.start)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggle(b.start);
                }
              }}
            >
              {/* Hit area taller and wider than the bar. */}
              <rect className="hit" x={i * step} y={0} width={step} height={H} />
              {b.accounts > 0 && (
                <>
                  <path
                    className={`bar ${b.start === selected ? 'picked' : hover === i ? 'on' : ''}`}
                    d={roundedTop(x, H - h, barW, h, Math.min(4, barW / 2, h))}
                  />
                  <text className="bar-value" x={x + barW / 2} y={H - h - 6} textAnchor="middle">
                    {b.accounts}
                  </text>
                </>
              )}
              {(everyTick || i % 5 === 4 || last) && (
                <text
                  x={last && !everyTick ? W : i * step + step / 2}
                  y={H + 16}
                  textAnchor={last && !everyTick ? 'end' : 'middle'}
                  className="tick"
                >
                  {tickLabel(b.start, unit)}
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
