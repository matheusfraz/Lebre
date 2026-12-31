import { useCallback, useState } from 'react';
import { AccountModal } from '../components/AccountModal';
import { Modal } from '../components/Modal';
import { OutcomeBadge } from '../components/OutcomeBadge';
import { PersonCard } from '../components/PersonCard';
import { Segmented } from '../components/Segmented';
import { api, errorText } from '../lib/api';
import { fmtDate, fmtDateTime, since } from '../lib/format';
import type { Report } from '../lib/types';
import { useLoad } from '../lib/useLoad';

type Tab = 'OPEN' | 'CLOSED';

const REASONS: Record<string, string> = {
  HARASSMENT: 'Assédio ou ofensa',
  SCAM: 'Golpe',
  FAKE_PROFILE: 'Perfil falso',
  SPAM: 'Spam',
  WORK_PHOTO: 'Foto falsa ou imprópria',
  OTHER: 'Outro motivo',
};

const images = (n: number) => (n === 1 ? '1 imagem' : `${n} imagens`);

/** Reports made from the "⋯" menu of a profile in the app. */
export function ReportsPage() {
  const [tab, setTab] = useState<Tab>('OPEN');
  const { data, error, loading, reload } = useLoad(useCallback(() => api<Report[]>(`/admin/reports?status=${tab}`), [tab]));
  const [open, setOpen] = useState<Report | null>(null);
  const [account, setAccount] = useState<string | null>(null);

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
                {r.reportedByPeople > 1 && <span className="badge yellow">{r.reportedByPeople} pessoas denunciaram</span>}
              </h3>
              {r.details && <p className="quote small">{r.details}</p>}
              <p className="muted small">
                Feita por {r.author.name ?? 'Sem nome'}
                {r.photoCount > 0 && <> · {images(r.photoCount)}</>}
                {r.additions.length > 0 && <> · completada em {fmtDateTime(r.additions.at(-1)!.createdAt)}</>}
              </p>
              {r.status !== 'OPEN' && (
                <p className="small">
                  Resultado: <OutcomeBadge report={r} /> em {fmtDateTime(r.reviewedAt)}
                  {r.resolutionNote && <> · “{r.resolutionNote}”</>}
                </p>
              )}
            </div>
            <div className="item-side">
              <span className="muted small" title={fmtDateTime(r.createdAt)}>
                {since(r.createdAt)}
              </span>
              <div className="row">
                {r.sanction && (
                  <button className="ghost" onClick={() => setAccount(r.targetId)}>
                    Ver conta
                  </button>
                )}
                <button className={r.status === 'OPEN' ? 'primary' : 'ghost'} onClick={() => setOpen(r)}>
                  {r.status === 'OPEN' ? 'Analisar' : 'Ver denúncia'}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {account && <AccountModal id={account} onClose={() => setAccount(null)} onChanged={() => void reload()} />}
      {open && (
        <ReportModal
          report={open}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            void reload();
          }}
          onPhotoDeleted={() => {
            setOpen({ ...open, workPhoto: null });
            void reload();
          }}
        />
      )}
    </div>
  );
}

function ReportModal({
  report: r,
  onClose,
  onDone,
  onPhotoDeleted,
}: {
  report: Report;
  onClose: () => void;
  onDone: () => void;
  onPhotoDeleted: () => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [punishing, setPunishing] = useState(false);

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

  // Punishing from here closes the report as resolved: back to the list, read again.
  if (punishing)
    return (
      <AccountModal
        id={r.targetId}
        reportId={r.status === 'OPEN' ? r.id : undefined}
        onClose={() => setPunishing(false)}
        onChanged={onDone}
      />
    );

  return (
    <Modal title={`Denúncia: ${REASONS[r.reason] ?? r.reason}`} onClose={onClose} wide>
      <div className="stack">
        <p className="muted small">Feita em {fmtDateTime(r.createdAt)}</p>
        {r.details ? <p className="quote">{r.details}</p> : <p className="muted">A pessoa não escreveu detalhes.</p>}
        {r.additions.map((a) => (
          <div key={a.id}>
            <p className="muted small">
              Completada em {fmtDateTime(a.createdAt)}
              {a.photoCount > 0 && <> · mais {images(a.photoCount)}</>}
            </p>
            {a.details && <p className="quote">{a.details}</p>}
          </div>
        ))}
        {r.reason === 'WORK_PHOTO' && <WorkPhoto report={r} onDeleted={onPhotoDeleted} />}
        <ReportPhotos report={r} />
        <div className="grid-2">
          <PersonCard
            title="Denunciado"
            person={r.target}
            extra={r.reportedByPeople === 1 ? '1 pessoa denunciou' : `${r.reportedByPeople} pessoas diferentes denunciaram`}
            action={
              !r.target.deletedAt && (
                <button className="danger-ghost row-button" onClick={() => setPunishing(true)}>
                  Avisar, suspender ou banir
                </button>
              )
            }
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
              “Resolvida”: você conferiu e tomou alguma providência fora do painel. Se avisar, suspender ou banir por aqui, ela já fica
              resolvida. “Arquivar”: não havia nada de errado. Nenhum dos dois avisa as pessoas.
            </p>
            {error && <p className="error">{error}</p>}
          </section>
        ) : (
          <p className="small">
            <OutcomeBadge report={r} /> em {fmtDateTime(r.reviewedAt)}
            {r.resolutionNote && <> · “{r.resolutionNote}”</>}
          </p>
        )}
      </div>
    </Modal>
  );
}

/** The work photo a report is about, on the profile for anyone to see, and the button that takes it out. */
function WorkPhoto({ report: r, onDeleted }: { report: Report; onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const photo = r.workPhoto;

  if (!photo) return <p className="muted small">A foto denunciada não está mais no perfil.</p>;

  async function remove() {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/reports/${r.id}/work-photo`, { method: 'DELETE' });
      onDeleted();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="docs">
        <a className="doc" href={photo.url} target="_blank" rel="noopener noreferrer">
          <img src={photo.url} alt="Foto denunciada" />
          <span className="doc-label">{photo.caption ?? 'Sem legenda'}</span>
        </a>
      </div>
      {confirming ? (
        <div className="row">
          <button className="danger" onClick={() => void remove()} disabled={busy}>
            {busy ? 'Apagando…' : 'Apagar de vez'}
          </button>
          <button className="ghost" onClick={() => setConfirming(false)} disabled={busy}>
            Cancelar
          </button>
          <span className="muted small">A foto sai do perfil na hora. A pessoa não recebe aviso.</span>
        </div>
      ) : (
        <button className="danger-ghost row-button" onClick={() => setConfirming(true)}>
          Apagar esta foto do perfil
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

/** The images of a report, behind a button: opening them is written to the history. */
function ReportPhotos({ report: r }: { report: Report }) {
  const [urls, setUrls] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function show() {
    setLoading(true);
    setError('');
    try {
      setUrls((await api<{ urls: string[] }>(`/admin/reports/${r.id}/photos`)).urls);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }

  if (r.photosDeletedAt) {
    return (
      <p className="muted small">As imagens foram apagadas em {fmtDate(r.photosDeletedAt)}, 30 dias depois de a denúncia ser fechada.</p>
    );
  }
  if (r.photoCount === 0) return null;
  if (!urls) {
    return (
      <div className="stack">
        <div className="docs-locked">
          <p className="muted small">Abrir as imagens fica registrado no histórico (LGPD).</p>
          <button className="ghost" onClick={() => void show()} disabled={loading}>
            {loading ? 'Abrindo…' : `Ver ${images(r.photoCount)}`}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }
  return (
    <div className="stack">
      <div className="docs">
        {urls.map((src, i) => (
          <a key={src} className="doc" href={src} target="_blank" rel="noopener noreferrer">
            <img src={src} alt={`Imagem ${i + 1} da denúncia`} />
            <span className="doc-label">Imagem {i + 1}</span>
          </a>
        ))}
      </div>
      <p className="muted small">Clique numa imagem para ver em tamanho real. Os links valem por poucos minutos.</p>
    </div>
  );
}
