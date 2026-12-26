import { fmtDate, fmtPhone } from '../lib/format';
import type { Person } from '../lib/types';

/** Who someone in a case is, with their contacts. */
export function PersonCard({ title, person, extra }: { title: string; person: Person; extra?: string }) {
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
