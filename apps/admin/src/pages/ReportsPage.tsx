import { useCallback, useState } from 'react';
import { Modal } from '../components/Modal';
import { Segmented } from '../components/Segmented';
import { api, errorText } from '../lib/api';
import { fmtDate, fmtDateTime, fmtPhone, since } from '../lib/format';
import type { Person, Report } from '../lib/types';
import { useLoad } from '../lib/useLoad';

type Tab = 'OPEN' | 'CLOSED';

const REASONS: Record<string, string> = {
  HARASSMENT: 'Assédio ou ofensa',
  SCAM: 'Golpe',
  FAKE_PROFILE: 'Perfil falso',
  SPAM: 'Spam',
  OTHER: 'Outro motivo',
};

/** Reports made from the "⋯" menu of a profile in the app. */
export function ReportsPage() {
  const [tab, setTab] = useState<Tab>('OPEN');
  const { data, error, loading, reload } = useLoad(useCallback(() => api<Report[]>(`/admin/reports?status=${tab}`), [tab]));
  const [open, setOpen] = useState<Report | null>(null);

  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Denúncias</h1>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            ['OPEN', 'Abertas'],
            ['CLOSED', 'Fechadas'],
          ]}
        />
      </div>
      {error && <p className="error">{error}</p>}
      {loading && !data && <p className="muted">Carregando…</p>}
      {data?.length === 0 && <p className="empty">{tab === 'OPEN' ? 'Nenhuma denúncia aberta.' : 'Nenhuma denúncia fechada ainda.'}</p>}

      <div className="list">
        {data?.map((r) => (
          <article key={r.id} className="item">
            <div className="item-main">
              <h3>
                <span className={`badge ${r.reason === 'SCAM' || r.reason === 'HARASSMENT' ? 'red' : ''}`}>
                  {REASONS[r.reason] ?? r.reason}
                </span>{' '}
                contra {r.target.name ?? 'Sem nome'}
                {r.reportsAgainstTarget > 1 && <span className="badge yellow">{r.reportsAgainstTarget} denúncias contra essa pessoa</span>}
              </h3>
              {r.details && <p className="quote small">{r.details}</p>}
              <p className="muted small">Feita por {r.author.name ?? 'Sem nome'}</p>
              {r.status !== 'OPEN' && (
                <p className="small">
                  {r.status === 'REVIEWED' ? <span className="badge green">Resolvida</span> : <span className="badge gray">Arquivada</span>}{' '}
                  em {fmtDateTime(r.reviewedAt)}
                  {r.resolutionNote && <> · “{r.resolutionNote}”</>}
                </p>
              )}
            </div>
            <div className="item-side">
              <span className="muted small" title={fmtDateTime(r.createdAt)}>
                {since(r.createdAt)}
              </span>
              <button className={r.status === 'OPEN' ? 'primary' : 'ghost'} onClick={() => setOpen(r)}>
                {r.status === 'OPEN' ? 'Analisar' : 'Ver'}
              </button>
            </div>
          </article>
        ))}
      </div>

      {open && (
        <ReportModal
          report={open}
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

function ReportModal({ report: r, onClose, onDone }: { report: Report; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function close(status: 'REVIEWED' | 'DISMISSED') {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/reports/${r.id}`, { method: 'PATCH', body: { status, note: note.trim() || undefined } });
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Modal title={`Denúncia: ${REASONS[r.reason] ?? r.reason}`} onClose={onClose} wide>
      <div className="stack">
        <p className="muted small">Feita em {fmtDateTime(r.createdAt)}</p>
        {r.details ? <p className="quote">{r.details}</p> : <p className="muted">A pessoa não escreveu detalhes.</p>}
        <div className="grid-2">
          <PersonCard
            title="Denunciado"
            person={r.target}
            extra={`${r.reportsAgainstTarget} ${r.reportsAgainstTarget === 1 ? 'denúncia' : 'denúncias'} no total`}
          />
          <PersonCard title="Quem denunciou" person={r.author} />
        </div>

        {r.status === 'OPEN' ? (
          <section className="decision stack">
            <label>
              Anotação (opcional, só aparece aqui no painel)
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                maxLength={1000}
                placeholder="Ex.: falei com os dois pelo WhatsApp."
              />
            </label>
            <div className="row">
              <button className="primary" onClick={() => void close('REVIEWED')} disabled={busy}>
                Resolvida
              </button>
              <button className="ghost" onClick={() => void close('DISMISSED')} disabled={busy}>
                Arquivar (sem problema)
              </button>
            </div>
            <p className="muted small">
              “Resolvida”: você conferiu e tomou alguma providência. “Arquivar”: não havia nada de errado. Nenhum dos dois avisa as pessoas.
            </p>
            {error && <p className="error">{error}</p>}
          </section>
        ) : (
          <p className="small">
            {r.status === 'REVIEWED' ? 'Resolvida' : 'Arquivada'} em {fmtDateTime(r.reviewedAt)}
            {r.resolutionNote && <> · “{r.resolutionNote}”</>}
          </p>
        )}
      </div>
    </Modal>
  );
}

function PersonCard({ title, person, extra }: { title: string; person: Person; extra?: string }) {
  const whatsapp = person.phone ? `https://wa.me/${person.phone.replace(/\D/g, '')}` : null;
  return (
    <section className="card tight">
      <h3>{title}</h3>
      <p>
        <strong>{person.name ?? 'Sem nome'}</strong> {person.deletedAt && <span className="badge gray">conta apagada</span>}
      </p>
      <p className="small">{person.email ?? '—'}</p>
      <p className="small">
        {fmtPhone(person.phone)}{' '}
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer">
            WhatsApp
          </a>
        )}
      </p>
      <p className="muted small">
        {person.professional ? `Profissional em ${person.professional.city}` : 'Cliente'} · conta desde {fmtDate(person.createdAt)}
      </p>
      {extra && <p className="small">{extra}</p>}
    </section>
  );
}
