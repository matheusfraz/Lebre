const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });
const number = new Intl.NumberFormat('pt-BR');

export const fmtDateTime = (value: string | null | undefined) => (value ? dateTime.format(new Date(value)) : '—');
export const fmtDate = (value: string | null | undefined) => (value ? date.format(new Date(value)) : '—');
export const fmtNumber = (value: number | undefined) => number.format(value ?? 0);

/** "há 3 dias", for how long something has been waiting. */
export function since(value: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'há 1 dia' : `há ${days} dias`;
}

/** Phone as typed (+5532999990000) shown as +55 (32) 99999-0000. */
export function fmtPhone(phone: string | null | undefined): string {
  if (!phone) return '—';
  const m = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(phone);
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : phone;
}
