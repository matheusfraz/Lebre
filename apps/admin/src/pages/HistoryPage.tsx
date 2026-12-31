import { useCallback } from 'react';
import { api } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import type { AdminAction } from '../lib/types';
import { useLoad } from '../lib/useLoad';

const ACTIONS: Record<string, string> = {
  'verification.files_opened': 'Abriu os documentos de',
  'verification.approved': 'Aprovou como profissional',
  'verification.rejected': 'Recusou como profissional',
  'report.photos_opened': 'Abriu as imagens da denúncia contra',
  'report.work_photo_deleted': 'Apagou a foto de trabalho de',
  'report.reviewed': 'Resolveu denúncia contra',
  'report.dismissed': 'Arquivou denúncia contra',
  'account.warned': 'Avisou',
  'account.suspended': 'Suspendeu',
  'account.banned': 'Baniu',
  'account.sanction_lifted': 'Desfez a punição de',
  // From when no-shows were judged here: the history keeps them.
  'no_show.chat_opened': 'Abriu a conversa da falta de',
  'no_show.confirmed': 'Manteve a falta de',
  'no_show.dismissed': 'Retirou a falta de',
};

/** Everything done on this site, newest first. Kept by the API; nothing here can change or delete it. */
export function HistoryPage() {
  const { data, error, loading } = useLoad(useCallback(() => api<AdminAction[]>('/admin/actions'), []));

  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Histórico</h1>
      </div>
      <p className="muted small">
        Tudo o que foi feito no painel, do mais novo para o mais antigo (últimas 200 ações). Ninguém consegue apagar.
      </p>
      {error && <p className="error">{error}</p>}
      {loading && !data && <p className="muted">Carregando…</p>}
      {data?.length === 0 && <p className="empty">Nada feito ainda.</p>}
      {data && data.length > 0 && (
        <table className="card">
          <thead>
            <tr>
              <th>Quando</th>
              <th>Quem</th>
              <th>O quê</th>
              <th>Observação</th>
            </tr>
          </thead>
          <tbody>
            {data.map((a) => (
              <tr key={a.id}>
                <td className="nowrap">{fmtDateTime(a.createdAt)}</td>
                <td>{a.admin?.email ?? a.admin?.name ?? a.adminId.slice(0, 8)}</td>
                <td>
                  {ACTIONS[a.action] ?? a.action} <strong>{a.subject?.name ?? a.subject?.email ?? '—'}</strong>
                </td>
                <td className="muted">{a.note ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
