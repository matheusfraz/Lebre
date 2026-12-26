import { useCallback, useState } from 'react';
import { Modal } from '../components/Modal';
import { PersonCard } from '../components/PersonCard';
import { Segmented } from '../components/Segmented';
import { api, errorText } from '../lib/api';
import { fmtDateTime, since } from '../lib/format';
import type { NoShow, NoShowMessage } from '../lib/types';
import { useLoad } from '../lib/useLoad';

type Tab = 'OPEN' | 'CLOSED';

/** Services the client says the professional missed and the professional says they went to: a person decides. */
export function NoShowsPage() {
  const [tab, setTab] = useState<Tab>('OPEN');
  const { data, error, loading, reload } = useLoad(useCallback(() => api<NoShow[]>(`/admin/no-shows?status=${tab}`), [tab]));
  const [open, setOpen] = useState<NoShow | null>(null);

  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Faltas contestadas</h1>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            ['OPEN', 'Para decidir'],
            ['CLOSED', 'Decididas'],
          ]}
        />
      </div>
      {error && <p className="error">{error}</p>}
      {loading && !data && <p className="muted">Carregando…</p>}
      {data?.length === 0 && <p className="empty">{tab === 'OPEN' ? 'Nenhuma falta para decidir.' : 'Nenhuma falta decidida ainda.'}</p>}

      <div className="list">
        {data?.map((n) => (
          <article key={n.id} className="item">
            <div className="item-main">
              <h3>
                {n.professional.name ?? 'Sem nome'} diz que foi, {n.client.name ?? 'Sem nome'} diz que não{' '}
                {n.contestedByClient > 1 && <span className="badge yellow">{n.contestedByClient} faltas contestadas desse cliente</span>}
              </h3>
              <p className="small">
                {n.service.order.category.name}, agendado para {fmtDateTime(n.service.scheduledStart)}
              </p>
              {n.reviewedAt && (
                <p className="small">
                  <Outcome noShow={n} /> em {fmtDateTime(n.reviewedAt)}
                  {n.resolutionNote && <> · “{n.resolutionNote}”</>}
                </p>
              )}
            </div>
            <div className="item-side">
              <span className="muted small" title={fmtDateTime(n.contestedAt)}>
                {n.contestedAt && since(n.contestedAt)}
              </span>
              <button className={n.status === 'CONTESTED' ? 'primary' : 'ghost'} onClick={() => setOpen(n)}>
                {n.status === 'CONTESTED' ? 'Analisar' : 'Ver'}
              </button>
            </div>
          </article>
        ))}
      </div>

      {open && (
        <NoShowModal
          noShow={open}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            void reload();
          }}
        />
      )}
    </div>
  );
}

function Outcome({ noShow: n }: { noShow: NoShow }) {
  return n.status === 'CONFIRMED' ? <span className="badge red">Falta mantida</span> : <span className="badge green">Falta retirada</span>;
}

function NoShowModal({ noShow: n, onClose, onDone }: { noShow: NoShow; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [chat, setChat] = useState<NoShowMessage[] | null>(null);

  async function run(act: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await act();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  }
  const openChat = () => run(async () => setChat(await api<NoShowMessage[]>(`/admin/no-shows/${n.id}/messages`)));
  const decide = (status: 'CONFIRMED' | 'DISMISSED') =>
    run(async () => {
      await api(`/admin/no-shows/${n.id}`, { method: 'PATCH', body: { status, note: note.trim() || undefined } });
      onDone();
    });

  const { service } = n;
  const contests = n.contestedByClient === 1 ? '1 falta contestada' : `${n.contestedByClient} faltas contestadas`;
  return (
    <Modal title="Falta contestada" onClose={onClose} wide>
      <div className="stack">
        <p className="quote">{service.order.description}</p>
        <dl className="kv">
          <dt>Agendado para</dt>
          <dd>{fmtDateTime(service.scheduledStart)}</dd>
          <dt>Valor</dt>
          <dd>{(service.quote.amountCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</dd>
          <dt>Profissional marcou como concluído</dt>
          <dd>{service.completedByProAt ? fmtDateTime(service.completedByProAt) : 'Não marcou'}</dd>
          {service.notDoneAt && (
            <>
              <dt>Cliente disse que ainda não tinha terminado</dt>
              <dd>{fmtDateTime(service.notDoneAt)}</dd>
            </>
          )}
          <dt>Cliente avisou “Não veio”</dt>
          <dd>{fmtDateTime(n.createdAt)}</dd>
          <dt>Profissional respondeu “Eu fui”</dt>
          <dd>{fmtDateTime(n.contestedAt)}</dd>
        </dl>
        <div className="grid-2">
          <PersonCard title="Profissional" person={n.professional} />
          <PersonCard title="Cliente" person={n.client} extra={`${contests}, retiradas por você: ${n.dismissedByClient}`} />
        </div>

        <section className="stack">
          <h3>Conversa dos dois</h3>
          {chat === null ? (
            <div className="row">
              <button className="ghost" onClick={() => void openChat()} disabled={busy}>
                Abrir a conversa
              </button>
              <span className="muted small">Fica registrado no Histórico.</span>
            </div>
          ) : chat.length === 0 ? (
            <p className="muted">Nenhuma mensagem desde o pedido.</p>
          ) : (
            <div className="chat">
              {chat.map((m) => (
                <p key={m.id} className="small">
                  <span className="muted">{fmtDateTime(m.createdAt)}</span>{' '}
                  <strong>
                    {m.event ? 'Lebre' : m.by === 'client' ? (n.client.name ?? 'Cliente') : (n.professional.name ?? 'Profissional')}:
                  </strong>{' '}
                  {m.text} {m.hasPhoto && <span className="badge gray">foto</span>}
                </p>
              ))}
            </div>
          )}
        </section>

        {n.status === 'CONTESTED' ? (
          <section className="decision stack">
            <label>
              Anotação (opcional, só aparece aqui no painel)
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
            </label>
            <div className="row">
              <button className="primary" onClick={() => void decide('DISMISSED')} disabled={busy}>
                Ele foi: retirar a falta
              </button>
              <button className="ghost" onClick={() => void decide('CONFIRMED')} disabled={busy}>
                Ele não foi: manter a falta
              </button>
            </div>
            <p className="muted small">
              O profissional recebe um aviso com a decisão. Duas faltas mantidas em 30 dias, de clientes diferentes, tiram o profissional
              dos pedidos abertos por 7 dias. Com a falta retirada, ele pode avaliar o cliente.
            </p>
          </section>
        ) : (
          <p className="small">
            <Outcome noShow={n} /> em {fmtDateTime(n.reviewedAt)}
            {n.resolutionNote && <> · “{n.resolutionNote}”</>}
          </p>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </Modal>
  );
}
