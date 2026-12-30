import { useCallback, useState } from 'react';
import { api, errorText } from '../lib/api';
import { fmtDate, fmtDateTime, fmtLastDay, fmtPhone } from '../lib/format';
import type { Account, Sanction, SanctionKind } from '../lib/types';
import { useLoad } from '../lib/useLoad';
import { CopyButton } from './CopyButton';
import { Modal } from './Modal';
import { Segmented } from './Segmented';
import { StandingBadge } from './StandingBadge';

export const KIND: Record<SanctionKind, string> = { WARNING: 'Aviso', SUSPENSION: 'Suspensão', BAN: 'Banimento' };
type Days = '7' | '15' | '30';

/** One account: how it stands, its history, and warning, suspending or banning it (also from a report). */
export function AccountModal({
  id,
  reportId,
  onClose,
  onChanged,
}: {
  id: string;
  /** The open report it comes from: closed as resolved together with the punishment. */
  reportId?: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { data: loaded, error } = useLoad(useCallback(() => api<Account>(`/admin/users/${id}`), [id]));
  const [changed, setChanged] = useState<Account | null>(null);
  const a = changed ?? loaded;

  const update = (account: Account) => {
    setChanged(account);
    onChanged();
  };

  return (
    <Modal
      title={a ? (a.name ?? 'Sem nome') : 'Conta'}
      subtitle={
        a && (
          <>
            <StandingBadge account={a} />
            {a.professional ? 'Profissional' : 'Cliente'} · conta desde {fmtDate(a.createdAt)}
          </>
        )
      }
      onClose={onClose}
      wide
    >
      {!a && <p className={error ? 'error' : 'muted'}>{error || 'Carregando…'}</p>}
      {a && (
        <div className="review">
          <div className="facts">
            <div className="fact">
              <span className="fact-label">E-mail</span>
              <span className="fact-value with-copy">
                <span className="cut">{a.email ?? '—'}</span>
                {a.email && <CopyButton text={a.email} />}
              </span>
            </div>
            <div className="fact">
              <span className="fact-label">Telefone</span>
              <span className="fact-value">{fmtPhone(a.phone)}</span>
            </div>
            <div className="fact">
              <span className="fact-label">Pessoas que denunciaram</span>
              <span className="fact-value">{a.reportedByPeople}</span>
            </div>
          </div>
          {a.isAdmin ? (
            <p className="notice small">Esta é uma conta de administrador. Ela não pode ser punida pelo painel.</p>
          ) : a.bannedAt ? (
            <p className="notice small">Esta conta está banida. Para mudar isso, desfaça o banimento no histórico abaixo.</p>
          ) : (
            <PunishForm account={a} reportId={reportId} onDone={update} />
          )}
          <SanctionHistory account={a} onDone={update} />
        </div>
      )}
    </Modal>
  );
}

function PunishForm({ account: a, reportId, onDone }: { account: Account; reportId?: string; onDone: (a: Account) => void }) {
  const [kind, setKind] = useState<SanctionKind>('WARNING');
  const [days, setDays] = useState<Days>('7');
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const text = reason.trim();
  const suspendedAlready = kind === 'SUSPENSION' && !!a.suspendedUntil;

  async function punish() {
    setBusy(true);
    setError('');
    try {
      const body = { kind, days: kind === 'SUSPENSION' ? Number(days) : undefined, reason: text, reportId };
      const account = await api<Account>(`/admin/users/${a.id}/sanctions`, { method: 'POST', body });
      setReason('');
      setConfirming(false);
      onDone(account);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const name = a.name?.split(/\s+/)[0] ?? 'esta pessoa';
  const action = kind === 'WARNING' ? 'Enviar aviso' : kind === 'SUSPENSION' ? `Suspender por ${days} dias` : 'Banir';

  const question = {
    WARNING: `Enviar este aviso para ${name}?`,
    SUSPENSION: `Suspender ${name} por ${days} dias?`,
    BAN: `Banir ${name}?`,
  }[kind];

  if (confirming) {
    return (
      <section className="review-section">
        <h3>{question}</h3>
        <p className="quote">{text}</p>
        <Consequences kind={kind} account={a} />
        {reportId && <p className="small">A denúncia fica marcada como resolvida.</p>}
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className={kind === 'WARNING' ? 'primary' : 'danger'} onClick={() => void punish()} disabled={busy}>
            {busy ? 'Enviando…' : `Sim, ${action.toLowerCase()}`}
          </button>
          <button className="ghost" onClick={() => setConfirming(false)} disabled={busy}>
            Voltar
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="review-section">
      <h3>Punir</h3>
      <div className="row wrap">
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            ['WARNING', 'Aviso'],
            ['SUSPENSION', 'Suspender'],
            ['BAN', 'Banir'],
          ]}
        />
        {kind === 'SUSPENSION' && (
          <Segmented
            value={days}
            onChange={setDays}
            options={[
              ['7', '7 dias'],
              ['15', '15 dias'],
              ['30', '30 dias'],
            ]}
          />
        )}
      </div>
      <p className="muted small">{SUMMARY[kind]}</p>
      <label>
        Motivo (a pessoa vai ler exatamente isto)
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="Ex.: você faltou a três serviços marcados sem avisar os clientes."
        />
      </label>
      {suspendedAlready && <p className="notice small">Já está suspensa. Para mudar o prazo, desfaça a suspensão no histórico abaixo.</p>}
      <div className="row">
        <button
          className={kind === 'WARNING' ? 'primary' : 'danger'}
          onClick={() => setConfirming(true)}
          disabled={text.length < 5 || suspendedAlready}
        >
          {action}
        </button>
      </div>
    </section>
  );
}

const SUMMARY: Record<SanctionKind, string> = {
  WARNING: 'A pessoa recebe uma mensagem no app. Nada mais muda na conta.',
  SUSPENSION: 'Entra no app, mas não faz pedidos, não manda orçamentos e sai da busca. Volta sozinha no fim do prazo.',
  BAN: 'Perde o acesso ao app. Só vê o motivo e o e-mail do suporte.',
};

/** What happens on confirming, with the numbers of this account. */
function Consequences({ kind, account: a }: { kind: SanctionKind; account: Account }) {
  if (kind === 'WARNING') return <p className="small">{SUMMARY.WARNING}</p>;
  const { bookedServices, openOrders, activeQuotes } = a.openWork;
  const ban = kind === 'BAN';
  const closed = [
    count(openOrders, 'pedido aberto', 'pedidos abertos'),
    count(activeQuotes, 'orçamento enviado', 'orçamentos enviados'),
  ].filter(Boolean);
  return (
    <ul className="consequences small">
      <li>{SUMMARY[kind]}</li>
      {closed.length > 0 && <li>Agora ela tem {closed.join(' e ')}: tudo isso é cancelado.</li>}
      {bookedServices > 0 && (
        <li>
          {ban
            ? `${count(bookedServices, 'serviço marcado é cancelado', 'serviços marcados são cancelados')}, e a outra pessoa é avisada.`
            : `${count(bookedServices, 'serviço marcado continua valendo', 'serviços marcados continuam valendo')} até terminar.`}
        </li>
      )}
      {a.professional?.paying && <li>{ban ? 'A cobrança da assinatura é cancelada na hora.' : 'A assinatura continua sendo cobrada.'}</li>}
      {ban && <li>O e-mail (e o CPF, se for profissional) não abre outra conta.</li>}
      <li>Dá para desfazer depois, mas o que foi cancelado não volta.</li>
    </ul>
  );
}

const count = (n: number, one: string, many: string) => (n === 0 ? '' : `${n} ${n === 1 ? one : many}`);

function SanctionHistory({ account: a, onDone }: { account: Account; onDone: (a: Account) => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function lift(id: string) {
    setBusy(true);
    setError('');
    try {
      onDone(await api<Account>(`/admin/sanctions/${id}/lift`, { method: 'POST' }));
      setAsking(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="review-section">
      <h3>Histórico</h3>
      {a.sanctions.length === 0 && <p className="muted small">Nunca foi avisada, suspensa ou banida.</p>}
      {a.sanctions.map((s) => {
        const over = !!s.endsAt && new Date(s.endsAt) <= new Date();
        return (
          <article key={s.id} className="sanction">
            <div className="stack-xs">
              <p>
                <strong>{KIND[s.kind]}</strong>
                {s.endsAt && ` até ${fmtLastDay(s.endsAt)}`} {status(s, over)}
              </p>
              <p className="quote small">{s.reason}</p>
              <p className="muted small">
                {fmtDateTime(s.createdAt)}
                {s.reportId && ' · veio de uma denúncia'}
                {s.liftedAt && ` · desfeito em ${fmtDateTime(s.liftedAt)}`}
                {s.kind !== 'BAN' && !s.liftedAt && (s.seenAt ? ` · lido em ${fmtDateTime(s.seenAt)}` : ' · ainda não lido no app')}
              </p>
            </div>
            {!s.liftedAt &&
              !over &&
              (asking === s.id ? (
                <div className="row">
                  <button className="primary row-button" onClick={() => void lift(s.id)} disabled={busy}>
                    {busy ? 'Desfazendo…' : 'Sim, desfazer'}
                  </button>
                  <button className="ghost row-button" onClick={() => setAsking(null)} disabled={busy}>
                    Não
                  </button>
                </div>
              ) : (
                <button className="ghost row-button" onClick={() => setAsking(s.id)}>
                  Desfazer
                </button>
              ))}
          </article>
        );
      })}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

function status(s: Sanction, over: boolean) {
  if (s.liftedAt) return <span className="badge gray">Desfeito</span>;
  if (over) return <span className="badge gray">Terminou</span>;
  return s.kind === 'WARNING' ? null : <span className="badge red">Valendo</span>;
}
