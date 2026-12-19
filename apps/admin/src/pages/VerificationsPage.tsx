import { useCallback, useState } from 'react';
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

  return (
    <Modal title={u.name ?? 'Pedido de profissional'} onClose={onClose} wide>
      <div className="stack">
        <dl className="kv">
          <dt>E-mail</dt>
          <dd>{u.email ?? '—'}</dd>
          <dt>Telefone</dt>
          <dd>
            {fmtPhone(u.phone)}{' '}
            {u.phoneVerifiedAt ? <span className="badge green">confirmado</span> : <span className="badge gray">não confirmado</span>}
          </dd>
          <dt>Cidade</dt>
          <dd>{v.professional.city}</dd>
          <dt>Categorias</dt>
          <dd>{v.professional.categories.join(', ') || '—'}</dd>
          <dt>Conta criada</dt>
          <dd>{fmtDate(u.createdAt)}</dd>
          <dt>Pedido enviado</dt>
          <dd>{fmtDateTime(v.createdAt)}</dd>
        </dl>
        {v.professional.description && <p className="quote">{v.professional.description}</p>}

        <section>
          <h3>Documento e selfie</h3>
          {v.filesDeletedAt ? (
            <p className="muted">
              Os arquivos já foram apagados ({fmtDate(v.filesDeletedAt)}), como manda a LGPD, 30 dias depois da análise.
            </p>
          ) : files ? (
            <>
              <div className="docs">
                <DocImage src={files.documentFront} label="Frente do documento" />
                <DocImage src={files.documentBack} label="Verso do documento" />
                <DocImage src={files.selfie} label="Selfie" />
              </div>
              <p className="muted small">Os links valem por poucos minutos. Clique numa imagem para ver em tamanho real.</p>
              <CpfCheck files={files} name={u.name} />
            </>
          ) : (
            <>
              <p className="muted small">Abrir os documentos fica registrado no histórico (LGPD).</p>
              <button className="ghost" onClick={() => void showFiles()} disabled={loadingFiles}>
                {loadingFiles ? 'Abrindo…' : 'Ver documentos'}
              </button>
            </>
          )}
          {filesError && <p className="error">{filesError}</p>}
        </section>

        {pending && (
          <section className="decision">
            {refusing ? (
              <div className="stack">
                <label>
                  Motivo da recusa (o profissional vê esse texto)
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    maxLength={500}
                    autoFocus
                    placeholder="Ex.: a selfie está borrada, envie outra."
                  />
                </label>
                <div className="row">
                  <button className="danger" onClick={() => void decide('REJECTED')} disabled={busy || reason.trim().length < 3}>
                    {busy ? 'Salvando…' : 'Confirmar recusa'}
                  </button>
                  <button className="ghost" onClick={() => setRefusing(false)} disabled={busy}>
                    Voltar
                  </button>
                </div>
              </div>
            ) : (
              <div className="row">
                <button className="primary" onClick={() => void decide('APPROVED')} disabled={busy || (!files && !v.filesDeletedAt)}>
                  {busy ? 'Salvando…' : 'Aprovar'}
                </button>
                <button className="danger-ghost" onClick={() => setRefusing(true)} disabled={busy}>
                  Recusar
                </button>
                {!files && !v.filesDeletedAt && <span className="muted small">Veja os documentos antes de aprovar.</span>}
              </div>
            )}
            {error && <p className="error">{error}</p>}
          </section>
        )}
      </div>
    </Modal>
  );
}

/** What to compare before approving, with the CPF and birth date ready to paste on the Receita site. */
function CpfCheck({ files, name }: { files: VerificationFiles; name: string | null }) {
  const [copied, setCopied] = useState('');
  async function copy(label: string, text: string) {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(label);
  }
  return (
    <div className="stack">
      <h3>Conferir o CPF</h3>
      <dl className="kv">
        <dt>CPF digitado</dt>
        <dd>
          {files.cpf ? (
            <>
              {fmtCpf(files.cpf)}{' '}
              <button className="ghost" onClick={() => void copy('cpf', files.cpf!)}>
                {copied === 'cpf' ? 'Copiado' : 'Copiar'}
              </button>
            </>
          ) : (
            '—'
          )}
        </dd>
        <dt>Nascimento</dt>
        <dd>
          {files.birthDate ? (
            <>
              {fmtBirth(files.birthDate)} ({ageOf(files.birthDate)} anos){' '}
              <button className="ghost" onClick={() => void copy('birth', fmtBirth(files.birthDate!))}>
                {copied === 'birth' ? 'Copiado' : 'Copiar'}
              </button>
            </>
          ) : (
            'não informado (pedido antigo)'
          )}
        </dd>
        <dt>Nome no cadastro</dt>
        <dd>{name ?? '—'}</dd>
      </dl>
      <p className="small">
        <a href={RECEITA_CPF_URL} target="_blank" rel="noopener noreferrer">
          Abrir a consulta de CPF da Receita Federal
        </a>{' '}
        (cole o CPF e a data, resolva o captcha e veja o nome).
      </p>
      <ul className="small">
        <li>O nome da Receita é o mesmo do documento e do cadastro?</li>
        <li>O CPF do documento é o mesmo digitado? A situação na Receita está “Regular”?</li>
        <li>O rosto da selfie é o da foto do documento, e a pessoa está segurando esse documento?</li>
      </ul>
    </div>
  );
}

function DocImage({ src, label }: { src: string; label: string }) {
  return (
    <figure>
      <a href={src} target="_blank" rel="noopener noreferrer">
        <img src={src} alt={label} />
      </a>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
