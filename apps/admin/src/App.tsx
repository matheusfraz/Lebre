import { useState } from 'react';
import mascot from './assets/mascot.png';
import { AuthGate } from './auth/AuthGate';
import { envMissing } from './lib/env';
import { DashboardPage } from './pages/DashboardPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { HistoryPage } from './pages/HistoryPage';
import { ReportsPage } from './pages/ReportsPage';
import { SanctionsPage } from './pages/SanctionsPage';
import { VerificationsPage } from './pages/VerificationsPage';

const PAGES = {
  dashboard: 'Painel',
  verifications: 'Profissionais',
  reports: 'Denúncias',
  sanctions: 'Punições',
  feedback: 'Feedbacks',
  history: 'Histórico',
} as const;
type Page = keyof typeof PAGES;

export function App() {
  if (envMissing) {
    return (
      <main className="auth">
        <div className="auth-card">
          <h1>Falta configurar</h1>
          <p className="muted">
            Copie <code>apps/admin/.env.example</code> para <code>apps/admin/.env</code> e preencha os valores.
          </p>
        </div>
      </main>
    );
  }
  return <AuthGate>{({ email, signOut }) => <Shell email={email} signOut={signOut} />}</AuthGate>;
}

function Shell({ email, signOut }: { email: string; signOut: () => void }) {
  const [page, setPage] = useState<Page>('dashboard');
  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-brand">
          <img src={mascot} alt="Lebre" />
          <span>Admin</span>
        </div>
        <nav>
          {(Object.keys(PAGES) as Page[]).map((p) => (
            <button key={p} className={page === p ? 'on' : ''} onClick={() => setPage(p)}>
              {PAGES[p]}
            </button>
          ))}
        </nav>
        <div className="who">
          <span className="muted">{email}</span>
          <button className="ghost" onClick={signOut}>
            Sair
          </button>
        </div>
      </header>
      <main className="content">
        {page === 'dashboard' && <DashboardPage go={setPage} />}
        {page === 'verifications' && <VerificationsPage />}
        {page === 'reports' && <ReportsPage />}
        {page === 'sanctions' && <SanctionsPage />}
        {page === 'feedback' && <FeedbackPage />}
        {page === 'history' && <HistoryPage />}
      </main>
    </div>
  );
}
