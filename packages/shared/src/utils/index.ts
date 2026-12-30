/** R$ 1.234,50 (whole amounts without cents: R$ 90). */
export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/** Keeps digits and adds the +55 country code. */
export function normalizePhoneBR(input: string): string {
  const digits = input.replace(/\D/g, '');
  return digits.startsWith('55') && digits.length > 11 ? `+${digits}` : `+55${digits}`;
}

export function initials(name?: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** "Leopoldina, MG". Without a state (old addresses), just the name. */
export function cityLabel(city: string, state?: string | null): string {
  return state ? `${city}, ${state}` : city;
}
