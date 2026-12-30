import type { ReactNode } from 'react';
import { fmtDate, fmtPhone } from '../lib/format';
import type { Person } from '../lib/types';
import { StandingBadge } from './StandingBadge';

/** Who someone in a case is, with their contacts. */
export function PersonCard({ title, person, extra, action }: { title: string; person: Person; extra?: string; action?: ReactNode }) {
  const whatsapp = person.phone ? `https://wa.me/${person.phone.replace(/\D/g, '')}` : null;
  return (
    <section className="card tight">
      <h3>{title}</h3>
      <p>
        <strong>{person.name ?? 'Sem nome'}</strong> {person.deletedAt && <span className="badge gray">conta apagada</span>}
        <StandingBadge account={person} />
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
      {action}
    </section>
  );
}
