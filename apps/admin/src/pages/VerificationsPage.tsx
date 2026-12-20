import { type ReactNode, useCallback, useState } from 'react';
import { CopyButton } from '../components/CopyButton';
import { Modal } from '../components/Modal';
import { Segmented } from '../components/Segmented';
import { api, errorText } from '../lib/api';
import { fmtDate, fmtDateTime, fmtPhone, since } from '../lib/format';
import type { Verification, VerificationFiles } from '../lib/types';
import { useLoad } from '../lib/useLoad';

type Tab = 'PENDING' | 'REVIEWED';

/**
 * Receita Federal's free page that shows the name of a CPF, given the CPF and the birth date (with a captcha,
 * so it is filled by hand). There is no free official API for it; a paid one (Serpro) can come later.
 */
const RECEITA_CPF_URL = 'https://servicos.receita.fazenda.gov.br/Servicos/CPF/ConsultaSituacao/ConsultaPublica.asp';

const fmtCpf = (cpf: string) => cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
const fmtBirth = (iso: string) => iso.split('-').reverse().join('/');

/** Full years on today's date. */
function ageOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  const hadBirthday = now.getMonth() + 1 > m || (now.getMonth() + 1 === m && now.getDate() >= d);
  return now.getFullYear() - y - (hadBirthday ? 0 : 1);
}

/** Requests to become a verified professional: documents + selfie, approved or refused by hand. */
export function VerificationsPage() {
  const [tab, setTab] = useState<Tab>('PENDING');
  const { data, error, loading, reload } = useLoad(useCallback(() => api<Verification[]>(`/admin/verifications?status=${tab}`), [tab]));
  const [open, setOpen] = useState<Verification | null>(null);

  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Pedidos para ser profissional</h1>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            ['PENDING', 'Esperando análise'],
            ['REVIEWED', 'Já analisados'],
          ]}
        />
      </div>
      {error && <p className="error">{error}</p>}
      {loading && !data && <p className="muted">Carregando…</p>}
      {data?.length === 0 && (
        <p className="empty">{tab === 'PENDING' ? 'Nenhum pedido esperando. Tudo em dia.' : 'Nenhum pedido analisado ainda.'}</p>
      )}

      <div className="list">
        {data?.map((v) => {
          const u = v.professional.user;
          return (
            <article key={v.id} className="item">
              <div className="item-main">
                <h3>
                  {u.name ?? 'Sem nome'} {u.deletedAt && <span className="badge gray">conta apagada</span>}
                </h3>
                <p className="muted small">
                  {v.professional.city} · {v.professional.categories.join(', ') || 'sem categoria'}
                </p>
                <p className="small">
                  {u.email ?? '—'} · {fmtPhone(u.phone)}
                </p>
                {v.status !== 'PENDING' && (
                  <p className="small">
                    <StatusBadge status={v.status} /> em {fmtDateTime(v.reviewedAt)}
                    {v.reason && <> · motivo: “{v.reason}”</>}
                  </p>
                )}
              </div>
              <div className="item-side">
                <span className="muted small" title={fmtDateTime(v.createdAt)}>
                  Enviado {since(v.createdAt)}
                </span>
                <button className={v.status === 'PENDING' ? 'primary' : 'ghost'} onClick={() => setOpen(v)}>
                  {v.status === 'PENDING' ? 'Analisar' : 'Ver'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {open && (
        <ReviewModal
          verification={open}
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

function StatusBadge({ status }: { status: Verification['status'] }) {
  if (status === 'APPROVED') return <span className="badge green">Aprovado</span>;
  if (status === 'REJECTED') return <span className="badge red">Recusado</span>;
  return <span className="badge">Esperando</span>;
}

function ReviewModal({ verification: v, onClose, onDone }: { verification: Verification; onClose: () => void; onDone: () => void }) {
  const [files, setFiles] = useState<VerificationFiles | null>(null);
  const [filesError, setFilesError] = useState('');
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const u = v.professional.user;
  const pending = v.status === 'PENDING';
  const mustSeeFiles = !files && !v.filesDeletedAt;

  async function showFiles() {
    setLoadingFiles(true);
    setFilesError('');
    try {
      setFiles(await api<VerificationFiles>(`/admin/verifications/${v.id}/files`));
    } catch (e) {
      setFilesError(errorText(e));
    } finally {
      setLoadingFiles(false);
    }
  }

  async function decide(decision: 'APPROVED' | 'REJECTED') {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/verifications/${v.id}/review`, {
        method: 'POST',
        body: decision === 'APPROVED' ? { decision } : { decision, reason: reason.trim() },
      });
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  const footer = pending ? (
    refusing ? (
      <div className="refuse">
        <label>
          Motivo da recusa <span className="muted">(o profissional vê esse texto)</span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={500}
            autoFocus
            placeholder="Ex.: a selfie está borrada, envie outra."
          />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="footer-actions">
          <button className="ghost" onClick={() => setRefusing(false)} disabled={busy}>
            Voltar
          </button>
          <button className="danger" onClick={() => void decide('REJECTED')} disabled={busy || reason.trim().length < 3}>
            {busy ? 'Salvando…' : 'Confirmar recusa'}
          </button>
        </div>
      </div>
    ) : (
      <>
        <span className="muted small">{mustSeeFiles ? 'Veja os documentos antes de aprovar.' : 'Conferiu tudo? Decida o pedido.'}</span>
        {error && <p className="error">{error}</p>}
        <div className="footer-actions">
          <button className="danger-ghost" onClick={() => setRefusing(true)} disabled={busy}>
            Recusar
          </button>
          <button className="primary" onClick={() => void decide('APPROVED')} disabled={busy || mustSeeFiles}>
            {busy ? 'Salvando…' : 'Aprovar profissional'}
          </button>
        </div>
      </>
    )
  ) : undefined;

  return (
    <Modal
      title={u.name ?? 'Pedido de profissional'}
      subtitle={
        <>
          <StatusBadge status={v.status} /> <span title={fmtDateTime(v.createdAt)}>Pedido enviado {since(v.createdAt)}</span>
          {v.status !== 'PENDING' && v.reviewedAt && <> · analisado em {fmtDateTime(v.reviewedAt)}</>}
        </>
      }
      footer={footer}
      onClose={onClose}
      wide
    >
      <div className="review">
        {v.reason && v.status === 'REJECTED' && <p className="notice">Motivo da recusa: “{v.reason}”</p>}

        <section className="facts">
          <Fact label="E-mail">
            {u.email ? (
              <span className="with-copy">
                <span className="cut" title={u.email}>
                  {u.email}
                </span>
                <CopyButton text={u.email} />
              </span>
            ) : (
              '—'
            )}
          </Fact>
          <Fact label="Telefone">
            {fmtPhone(u.phone)} <span className="fact-note">{u.phoneVerifiedAt ? 'confirmado' : 'não confirmado'}</span>
          </Fact>
          <Fact label="Cidade">{v.professional.city}</Fact>
          <Fact label="Categorias">
            {v.professional.categories.length ? (
              <span className="chips">
                {v.professional.categories.map((c) => (
                  <span key={c} className="chip-tag">
                    {c}
                  </span>
                ))}
              </span>
            ) : (
              '—'
            )}
          </Fact>
          <Fact label="Conta criada">{fmtDate(u.createdAt)}</Fact>
          <Fact label="Pedido enviado">{fmtDateTime(v.createdAt)}</Fact>
        </section>
        {v.professional.description && (
          <figure className="bio">
            <figcaption>Como se apresenta</figcaption>
            <blockquote>{v.professional.description}</blockquote>
          </figure>
        )}

        <section className="review-section">
          <h3>Documento e selfie</h3>
          {v.filesDeletedAt ? (
            <p className="muted">
              Os arquivos já foram apagados ({fmtDate(v.filesDeletedAt)}), como manda a LGPD, 30 dias depois da análise.
            </p>
          ) : files ? (
            <>
              <div className="docs">
                <DocImage src={files.documentFront} label="Frente" />
                <DocImage src={files.documentBack} label="Verso" />
                <DocImage src={files.selfie} label="Selfie" />
              </div>
              <p className="muted small">Clique numa imagem para ver em tamanho real. Os links valem por poucos minutos.</p>
            </>
          ) : (
            <div className="docs-locked">
              <p className="muted small">Abrir os documentos fica registrado no histórico (LGPD).</p>
              <button className="ghost" onClick={() => void showFiles()} disabled={loadingFiles}>
                {loadingFiles ? 'Abrindo…' : 'Ver documentos'}
              </button>
            </div>
          )}
          {filesError && <p className="error">{filesError}</p>}
        </section>

        {files && <CpfCheck files={files} name={u.name} />}
      </div>
    </Modal>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fact">
      <span className="fact-label">{label}</span>
      <span className="fact-value">{children}</span>
    </div>
  );
}

/** What to compare before approving, with the CPF and birth date ready to paste on the Receita site. */
function CpfCheck({ files, name }: { files: VerificationFiles; name: string | null }) {
  const checks = [
    'O nome da Receita é o mesmo do documento e do cadastro',
    'O CPF do documento é o digitado e está “Regular” na Receita',
    'O rosto da selfie é o do documento, e a pessoa segura esse documento',
  ];
  const [done, setDone] = useState<boolean[]>(checks.map(() => false));

  return (
    <section className="review-section">
      <h3>Conferir na Receita</h3>
      <div className="cpf-grid">
        <div className="cpf-data">
          <Fact label="CPF digitado">
            {files.cpf ? (
              <span className="with-copy">
                <span className="mono-num">{fmtCpf(files.cpf)}</span>
                <CopyButton text={files.cpf} label="CPF" />
              </span>
            ) : (
              '—'
            )}
          </Fact>
          <Fact label="Nascimento">
            {files.birthDate ? (
              <span className="with-copy">
                <span className="mono-num">{fmtBirth(files.birthDate)}</span>
                <span className="fact-note">{ageOf(files.birthDate)} anos</span>
                <CopyButton text={fmtBirth(files.birthDate)} label="data de nascimento" />
              </span>
            ) : (
              'não informado (pedido antigo)'
            )}
          </Fact>
          <Fact label="Nome no cadastro">{name ?? '—'}</Fact>
          <a className="receita-link" href={RECEITA_CPF_URL} target="_blank" rel="noopener noreferrer">
            Abrir a consulta de CPF da Receita
          </a>
          <p className="muted small">Cole o CPF e a data, resolva o captcha e veja o nome.</p>
        </div>
        <ul className="checklist">
          {checks.map((text, i) => (
            <li key={text}>
              <label>
                <input type="checkbox" checked={done[i]} onChange={() => setDone((d) => d.map((x, j) => (j === i ? !x : x)))} />
                <span>{text}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function DocImage({ src, label }: { src: string; label: string }) {
  return (
    <a className="doc" href={src} target="_blank" rel="noopener noreferrer">
      <img src={src} alt={label} />
      <span className="doc-label">{label}</span>
    </a>
  );
}
