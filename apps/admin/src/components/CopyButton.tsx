import { useEffect, useRef, useState } from 'react';

/** Copies a value (the whole of it, even when it shows cut) and says so for a moment. */
export function CopyButton({ text, label = 'e-mail' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      className={`copy ${copied ? 'done' : ''}`}
      onClick={() => void copy()}
      aria-label={copied ? 'Copiado' : `Copiar ${label}: ${text}`}
      title={copied ? 'Copiado' : `Copiar ${label}`}
    >
      {copied ? (
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <path
            d="M15.5 5.5V5a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 5v8A1.5 1.5 0 0 0 6 14.5h.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          />
        </svg>
      )}
      {copied && <span className="copied-tip">Copiado</span>}
    </button>
  );
}
