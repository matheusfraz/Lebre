import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { api, ApiError, errorText } from '../lib/api';
import { env } from '../lib/env';
import { supabase } from '../lib/supabase';
import mascot from '../assets/mascot.png';

type Stage =
  | { name: 'loading' }
  | { name: 'email'; notice?: string }
  | { name: 'code'; email: string }
  | { name: 'enroll'; factorId: string; qr: string; secret: string }
  | { name: 'mfa'; factorId: string }
  | { name: 'ready'; email: string };

/** Signed out after this long without using the site. */
const IDLE_LIMIT_MS = 30 * 60_000;

/**
 * Locks before anything shows: the e-mail code, which the API sends only to an existing account with is_admin
 * in the database AND the e-mail on the API's ADMIN_EMAILS (same answer for any e-mail, so the page never tells
 * who has an account), the API checking that again on the session, and the 6-digit code of an authenticator app
 * (Google Authenticator, Authy...), set up on the first sign-in.
 */
export function AuthGate({ children }: { children: (props: { email: string; signOut: () => void }) => ReactNode }) {
  const [stage, setStage] = useState<Stage>({ name: 'loading' });

  const signOut = useCallback(async (notice?: string) => {
    // Only this browser: the default would sign the person out of the app on their phone too.
    await supabase.auth.signOut({ scope: 'local' });
    setStage({ name: 'email', notice });
  }, []);

  /** After the e-mail code (or on reload): is this an admin, and which step is missing? */
  const check = useCallback(async () => {
    setStage({ name: 'loading' });
    try {
      const session = await api<{ email: string | null; mfa: boolean }>('/admin/session');
      if (session.mfa) return setStage({ name: 'ready', email: session.email ?? '' });

      const { data: factors, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      const verified = factors.totp.find((f) => f.status === 'verified');
      if (verified) return setStage({ name: 'mfa', factorId: verified.id });

      // First sign-in: set up the authenticator app. Leftovers of a set-up that was not finished go first.
      for (const f of factors.all.filter((f) => f.status === 'unverified')) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Lebre Admin' });
      if (enrollError) throw enrollError;
      setStage({ name: 'enroll', factorId: enrolled.id, qr: enrolled.totp.qr_code, secret: enrolled.totp.secret });
    } catch (e) {
      await signOut(e instanceof ApiError && e.status === 403 ? 'Esta conta não tem acesso ao painel.' : errorText(e));
    }
  }, [signOut]);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => (data.session ? check() : setStage({ name: 'email' })));
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setStage((s) => (s.name === 'email' ? s : { name: 'email' }));
    });
    return () => data.subscription.unsubscribe();
  }, [check]);

  // Idle sign-out once inside.
  const ready = stage.name === 'ready';
  useEffect(() => {
    if (!ready) return;
    let timer = window.setTimeout(() => void signOut('Você ficou 30 minutos sem usar o painel. Entre de novo.'), IDLE_LIMIT_MS);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void signOut('Você ficou 30 minutos sem usar o painel. Entre de novo.'), IDLE_LIMIT_MS);
    };
    const events = ['pointerdown', 'keydown', 'scroll'] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [ready, signOut]);

  if (stage.name === 'ready') return <>{children({ email: stage.email, signOut: () => void signOut() })}</>;

  return (
    <main className="auth">
      <div className="auth-card">
        <img className="auth-mascot" src={mascot} alt="" />
        <div className="brand">
          <span className="brand-mark">L</span> Lebre <span className="brand-tag">Admin</span>
        </div>
        {stage.name === 'loading' && <p className="muted">Carregando…</p>}
        {stage.name === 'email' && <EmailStep notice={stage.notice} onSent={(email) => setStage({ name: 'code', email })} />}
        {stage.name === 'code' && <CodeStep email={stage.email} onBack={() => setStage({ name: 'email' })} onVerified={check} />}
        {stage.name === 'enroll' && <EnrollStep {...stage} onDone={check} onCancel={() => void signOut()} />}
        {stage.name === 'mfa' && <MfaStep factorId={stage.factorId} onDone={check} onCancel={() => void signOut()} />}
      </div>
    </main>
  );
}

function EmailStep({ notice, onSent }: { notice?: string; onSent: (email: string) => void }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const clean = email.trim().toLowerCase();
    try {
      // The API sends the code only if this e-mail may get in, and answers the same for any e-mail.
      const res = await fetch(`${env.apiUrl}/admin/sign-in-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean }),
        credentials: 'omit',
      });
      if (res.status === 429) {
        const minutes = Math.max(1, Math.ceil(Number(res.headers.get('Retry-After') ?? 900) / 60));
        return setError(`Muitas tentativas. Espere ${minutes} min e tente de novo.`);
      }
      if (res.status === 400) return setError('Digite um e-mail válido.');
      if (!res.ok) return setError('Não foi possível pedir o código agora. Tente em alguns minutos.');
      onSent(clean);
    } catch {
      setError('Não foi possível falar com a API. Ela está no ar?');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="stack">
      <h1>Entrar</h1>
      {notice && <p className="notice">{notice}</p>}
      <label>
        E-mail
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? 'Enviando…' : 'Enviar código'}
      </button>
    </form>
  );
}

function CodeStep({ email, onBack, onVerified }: { email: string; onBack: () => void; onVerified: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) return setError('Código errado ou vencido.');
    onVerified();
  }

  return (
    <form onSubmit={submit} className="stack">
      <h1>Código do e-mail</h1>
      <p className="muted">Se esse e-mail tiver acesso ao painel, o código de 6 dígitos chega em instantes em {email}.</p>
      <CodeInput value={code} onChange={setCode} />
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy || code.length !== 6}>
        {busy ? 'Conferindo…' : 'Continuar'}
      </button>
      <button type="button" className="link" onClick={onBack}>
        Usar outro e-mail
      </button>
    </form>
  );
}

function EnrollStep({
  factorId,
  qr,
  secret,
  onDone,
  onCancel,
}: {
  factorId: string;
  qr: string;
  secret: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (error) return setError('Código errado. Confira o horário do celular e tente o código novo.');
    onDone();
  }

  return (
    <form onSubmit={submit} className="stack">
      <h1>Proteja o painel</h1>
      <p className="muted">
        Primeiro acesso: abra um aplicativo autenticador no celular (Google Authenticator, Microsoft Authenticator ou Authy), leia o QR code
        e digite o código de 6 dígitos que aparecer. Daqui pra frente, ele será pedido em toda entrada.
      </p>
      <img className="qr" src={qr} alt="QR code para o aplicativo autenticador" />
      <details>
        <summary>Não consigo ler o QR code</summary>
        <p className="muted">Digite esta chave no aplicativo:</p>
        <code className="secret">{secret}</code>
      </details>
      <CodeInput value={code} onChange={setCode} />
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy || code.length !== 6}>
        {busy ? 'Conferindo…' : 'Ativar e entrar'}
      </button>
      <button type="button" className="link" onClick={onCancel}>
        Sair
      </button>
    </form>
  );
}

function MfaStep({ factorId, onDone, onCancel }: { factorId: string; onDone: () => void; onCancel: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (error) return setError('Código errado ou vencido. Use o código que está aparecendo agora.');
    onDone();
  }

  return (
    <form onSubmit={submit} className="stack">
      <h1>Código do autenticador</h1>
      <p className="muted">Digite o código de 6 dígitos do seu aplicativo autenticador.</p>
      <CodeInput value={code} onChange={setCode} />
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy || code.length !== 6}>
        {busy ? 'Conferindo…' : 'Entrar'}
      </button>
      <button type="button" className="link" onClick={onCancel}>
        Sair
      </button>
    </form>
  );
}

function CodeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      className="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      placeholder="000000"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      autoFocus
      aria-label="Código de 6 dígitos"
    />
  );
}
