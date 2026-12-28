import { type BookingStatus, DIRECT_ORDER_DEADLINE_HOURS, type OrderStatus, type OrderType, type QuoteStatus } from '@lebre/shared';
import { CircleCheck, CircleX, type LucideIcon } from 'lucide-react-native';
import { colors } from '@/theme';

/** How long the professional has to answer a direct order. */
export const directDeadline = `${DIRECT_ORDER_DEADLINE_HOURS} horas`;

export interface StatusStyle {
  label: string;
  color: string;
  icon?: LucideIcon;
}

export const orderStatus: Record<OrderStatus, StatusStyle> = {
  OPEN: { label: 'Aguardando orçamentos', color: colors.yellow },
  NEGOTIATING: { label: 'Recebendo orçamentos', color: colors.yellow },
  CLOSED: { label: 'Serviço agendado', color: colors.successSoft, icon: CircleCheck },
  COMPLETED: { label: 'Concluído', color: colors.category.mint, icon: CircleCheck },
  CANCELLED: { label: 'Pedido cancelado', color: colors.category.coral, icon: CircleX },
  EXPIRED: { label: 'Expirado', color: colors.category.coral },
};

/** Status label of an order, worded for direct orders ("Aguardando Carlos", "Carlos não respondeu"). */
export function orderStatusFor(order: {
  type: 'OPEN' | 'DIRECT';
  status: OrderStatus;
  targetProfessional: { user: { name: string | null } } | null;
  declinedAt?: string | null;
  deadlineMissedAt?: string | null;
}): StatusStyle {
  if (order.type === 'DIRECT') {
    const name = firstName(order.targetProfessional?.user.name) || 'o profissional';
    if (order.status === 'OPEN') return { label: `Aguardando ${name} responder`, color: colors.yellow };
    if (order.status === 'NEGOTIATING') return { label: `${name} enviou um orçamento`, color: colors.yellow };
    if (order.status === 'EXPIRED' && order.declinedAt) return { label: `${name} não pode atender`, color: colors.category.coral };
    // Neither refused nor late: the client rejected the quote.
    if (order.status === 'EXPIRED' && !order.deadlineMissedAt)
      return { label: `Você recusou o orçamento de ${name}`, color: colors.category.coral };
    if (order.status === 'EXPIRED') return { label: `${name} não respondeu a tempo`, color: colors.category.coral };
  }
  return orderStatus[order.status];
}

/** Status of a booked service, as shown on the chat card and in "Serviços agendados". */
export const bookingStatusStyle: Record<BookingStatus, StatusStyle> = {
  SCHEDULED: { label: 'Serviço agendado', color: colors.successSoft, icon: CircleCheck },
  COMPLETED: { label: 'Serviço concluído', color: colors.category.mint, icon: CircleCheck },
  NO_SHOW: { label: 'Serviço não realizado', color: colors.category.coral, icon: CircleX },
  CANCELLED: { label: 'Serviço cancelado', color: colors.category.coral, icon: CircleX },
};

/** The day a service was finished: when the professional said so, even if the client answered days later. */
export const finishedAt = (b: { completedByProAt?: string | null; completedAt?: string | null }) => b.completedByProAt ?? b.completedAt;

/**
 * Same, with its day: "Agendado para 27/12 às 9h", "Em andamento" after the code, then "Concluído em 27/12". In between,
 * when the professional finished and the client (`isClient`: who is reading) still has to answer.
 */
export function bookingStatusFor(
  b: {
    status: BookingStatus;
    scheduledStart: string;
    startedAt?: string | null;
    completedByProAt?: string | null;
    completedAt?: string | null;
  },
  isClient: boolean,
): StatusStyle {
  const finished = finishedAt(b);
  if (b.status === 'COMPLETED' && finished) return { ...bookingStatusStyle.COMPLETED, label: `Concluído em ${formatDay(finished)}` };
  if (b.status !== 'SCHEDULED') return bookingStatusStyle[b.status];
  if (b.completedByProAt) return { label: isClient ? 'Confirme se terminou' : 'Falta o cliente confirmar', color: colors.yellow };
  if (b.startedAt) return { label: 'Em andamento', color: colors.yellow };
  return { ...bookingStatusStyle.SCHEDULED, label: `Agendado para ${formatSchedule(b.scheduledStart)}` };
}

/** Status of a quote the professional sent, as listed in "Trabalho". */
export const quoteStatusStyle: Record<QuoteStatus, StatusStyle> = {
  SENT: { label: 'Aguardando resposta', color: colors.yellow },
  PAUSED: { label: 'Pausado (agenda cheia)', color: colors.lavender },
  ACCEPTED: { label: 'Orçamento aceito', color: colors.successSoft, icon: CircleCheck },
  REJECTED: { label: 'Orçamento recusado', color: colors.category.coral, icon: CircleX },
  WITHDRAWN: { label: 'Você retirou o orçamento', color: colors.lavender, icon: CircleX },
  EXPIRED: { label: 'Sem horários livres. Mande novos', color: colors.category.coral },
};

/** An accepted quote whose service was cancelled or missed: it no longer holds the order. */
export const serviceFell = (q: { booking?: { status: BookingStatus } | null }) =>
  q.booking?.status === 'CANCELLED' || q.booking?.status === 'NO_SHOW';

/** Same, noting when the order closed before the client chose, or when the service of an accepted quote did not happen. */
export function quoteStatusFor(q: {
  status: QuoteStatus;
  order: { status: OrderStatus };
  booking?: { status: BookingStatus } | null;
}): StatusStyle {
  if (q.booking && serviceFell(q)) return bookingStatusStyle[q.booking.status];
  if (q.status === 'EXPIRED' && q.order.status !== 'OPEN' && q.order.status !== 'NEGOTIATING')
    return { label: 'Sem horários livres', color: colors.lavender };
  const waiting = q.status === 'SENT' || q.status === 'PAUSED';
  if (waiting && (q.order.status === 'CANCELLED' || q.order.status === 'EXPIRED'))
    return { label: 'Pedido encerrado', color: colors.category.coral, icon: CircleX };
  return quoteStatusStyle[q.status];
}

/**
 * An order as the professional sees it: about their own quote ("Aguardando resposta", "Orçamento aceito"...),
 * never the client's "Aguardando orçamentos". A direct order waits only for them: "Esperando seu orçamento".
 */
export function orderStatusForPro(o: {
  type: OrderType;
  status: OrderStatus;
  myQuote: { status: QuoteStatus; booking?: { status: BookingStatus } | null } | null;
  declinedAt?: string | null;
}): StatusStyle {
  if (o.declinedAt) return { label: 'Você recusou este pedido', color: colors.category.coral, icon: CircleX };
  if (o.myQuote) return quoteStatusFor({ ...o.myQuote, order: { status: o.status } });
  if (o.status === 'OPEN' || o.status === 'NEGOTIATING')
    return { label: o.type === 'DIRECT' ? 'Esperando seu orçamento' : 'Aberto para orçamentos', color: colors.yellow };
  if (o.status === 'EXPIRED') return { label: 'Pedido expirado', color: colors.category.coral, icon: CircleX };
  if (o.status === 'CANCELLED') return orderStatus.CANCELLED;
  return { label: 'O cliente escolheu outro profissional', color: colors.lavender };
}

/** "hoje, 14:30", "amanhã, 09:00", "12/12, 10:00". */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  const diffDays = Math.round((new Date(d.toDateString()).getTime() - new Date(today.toDateString()).getTime()) / 86_400_000);
  if (diffDays === 0) return `hoje, ${time}`;
  if (diffDays === 1) return `amanhã, ${time}`;
  if (diffDays === -1) return `ontem, ${time}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${time}`;
}

/** "27/12". */
export const formatDay = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** "9h", "14h30". */
export function formatClock(iso: string): string {
  const d = new Date(iso);
  return `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : ''}`;
}

/** When a service is booked for, always with the day of the month: "27/12 às 9h", "27/12 às 14h30". */
export function formatSchedule(iso: string): string {
  return `${formatDay(iso)} às ${formatClock(iso)}`;
}

export const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** "Segunda". */
export const weekdayOf = (iso: string) => WEEKDAYS[new Date(iso).getDay()];

/** Days and hours, soonest first, by day: "28/12" with its 9h and 14h, then "29/12" with its 15h. */
export function byDay(starts: string[]): { day: string; starts: string[] }[] {
  const days: { day: string; starts: string[] }[] = [];
  for (const start of starts) {
    const last = days.at(-1);
    if (last && new Date(last.starts[0]).toDateString() === new Date(start).toDateString()) last.starts.push(start);
    else days.push({ day: formatDay(start), starts: [start] });
  }
  return days;
}

/** "1 pedido", "4 pedidos", "nenhum". */
export const countWords = (n: number, one: string, many: string) => (n === 0 ? 'nenhum' : `${n} ${n === 1 ? one : many}`);

/** "9h", "9h e 14h", "9h, 14h e 16h". */
export const joinWords = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} e ${words.at(-1)}`);

/** Several days and hours in a line: "28/12 às 9h e 14h, 29/12 às 15h". */
export const formatStarts = (starts: string[]) =>
  byDay(starts)
    .map((d) => `${d.day} às ${joinWords(d.starts.map(formatClock))}`)
    .join(', ');

/** How far the day of a service is: "Hoje", "Amanhã", "Faltam 5 dias". Nothing once it has passed. */
export function daysUntilService(iso: string): string | undefined {
  const days = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  if (days < 0) return undefined;
  return days === 0 ? 'Hoje' : days === 1 ? 'Amanhã' : `Faltam ${days} dias`;
}

/** The same, inside a sentence and with the hour: "hoje às 21h", "amanhã às 6h", "27/12 às 9h". */
export function formatSoon(iso: string): string {
  const day = daysUntilService(iso);
  return day === 'Hoje' || day === 'Amanhã' ? `${day.toLowerCase()} às ${formatClock(iso)}` : formatSchedule(iso);
}

/** "20:34". */
export const formatTime = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** The day of a message: "Hoje", "Ontem", "23/12". */
export function formatPastDay(iso: string): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const day = new Date(iso);
  return sameDay(day, new Date()) ? 'Hoje' : sameDay(day, yesterday) ? 'Ontem' : formatDay(iso);
}

/** Until when the client wants the service: "Até 29/12", or "O mais cedo possível" when they set no last day. */
export const wantedBy = (startBy: string | null) => (startBy ? `Até ${formatDay(startBy)}` : 'O mais cedo possível');

/** "há 5 min", "há 2 h", "há 3 dias". */
export function timeAgo(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const h = Math.round(minutes / 60);
  if (h < 24) return `há ${h} h`;
  const days = Math.round(h / 24);
  return `há ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

/** "faltam 3 h", "faltam 2 dias". */
export function timeLeft(iso: string): string {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (minutes <= 0) return 'encerrado';
  if (minutes < 60) return `faltam ${minutes} min`;
  const h = Math.round(minutes / 60);
  if (h < 48) return `faltam ${h} h`;
  return `faltam ${Math.round(h / 24)} dias`;
}

export function formatKm(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace('.', ',')} km`;
}

export function formatRating(rating: number): string {
  return rating.toFixed(1).replace('.', ',');
}

export function firstName(name?: string | null): string {
  return name?.trim().split(/\s+/)[0] ?? '';
}

/** How a person who deleted the account shows everywhere: no name, no photo, no way to reach them. */
export const DELETED_ACCOUNT = 'Conta excluída';

type Person = { name?: string | null; deletedAt?: string | null } | null | undefined;

export const isDeleted = (person: Person): boolean => !!person?.deletedAt;

/** The person's name, "Conta excluída" once they deleted the account, or the fallback when there is no name. */
export function personName(person: Person, fallback = ''): string {
  if (isDeleted(person)) return DELETED_ACCOUNT;
  return person?.name || fallback;
}

/** Same, first name only ("Conta excluída" stays whole). */
export function personFirstName(person: Person, fallback = ''): string {
  if (isDeleted(person)) return DELETED_ACCOUNT;
  return firstName(person?.name) || fallback;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isEmail(input: string): boolean {
  return EMAIL.test(input.trim());
}

/** Local digits of a Brazilian number, without the +55: "+5532998765432" and "(32) 99876-5432" give "32998765432". */
function localDigits(input: string): string {
  const digits = input.replace(/\D/g, '');
  return (digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits).slice(0, 11);
}

/** As the person types, and to show a saved number: (32) 99876-5432. */
export function maskPhoneBR(input: string): string {
  const d = localDigits(input);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** A mobile number with area code (11 digits, starting with 9), the only kind the API accepts. */
export function isMobilePhoneBR(input: string): boolean {
  return /^[1-9]{2}9\d{8}$/.test(localDigits(input));
}
