import {
  type BookingStatus,
  DIRECT_ORDER_DEADLINE_HOURS,
  type OrderStatus,
  type QuoteStatus,
  URGENT_DIRECT_DEADLINE_HOURS,
} from '@lebre/shared';
import { CircleCheck, CircleX, type LucideIcon } from 'lucide-react-native';
import { colors } from '@/theme';

/** An urgent order still inside its 24 h. After that it is a normal one, even on a screen left open. */
export function isUrgent(urgentUntil: string | null | undefined): urgentUntil is string {
  return !!urgentUntil && new Date(urgentUntil).getTime() > Date.now();
}

/** How long the professional has to answer a direct order: "4 horas", or "1 hora" when it is urgent. */
export function directDeadline(urgent: boolean): string {
  const hours = urgent ? URGENT_DIRECT_DEADLINE_HOURS : DIRECT_ORDER_DEADLINE_HOURS;
  return `${hours} ${hours === 1 ? 'hora' : 'horas'}`;
}

export interface StatusStyle {
  label: string;
  color: string;
  icon?: LucideIcon;
}

export const orderStatus: Record<OrderStatus, StatusStyle> = {
  OPEN: { label: 'Aguardando orçamentos', color: colors.yellow },
  NEGOTIATING: { label: 'Recebendo orçamentos', color: colors.yellow },
  CLOSED: { label: 'Serviço agendado', color: colors.successSoft, icon: CircleCheck },
  IN_PROGRESS: { label: 'Serviço em andamento', color: colors.successSoft, icon: CircleCheck },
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

export const bookingStatus: Record<BookingStatus, string> = {
  SCHEDULED: 'Confirmado',
  IN_PROGRESS: 'Em serviço',
  COMPLETED: 'Concluído',
  NO_SHOW: 'Profissional não compareceu',
  CANCELLED: 'Cancelado',
};

/** Status of a booked service, as shown on the chat card and in "Serviços agendados". */
export const bookingStatusStyle: Record<BookingStatus, StatusStyle> = {
  SCHEDULED: { label: 'Serviço agendado', color: colors.successSoft, icon: CircleCheck },
  IN_PROGRESS: { label: 'Serviço em andamento', color: colors.successSoft, icon: CircleCheck },
  COMPLETED: { label: 'Serviço concluído', color: colors.category.mint, icon: CircleCheck },
  NO_SHOW: { label: 'Profissional não compareceu', color: colors.category.coral, icon: CircleX },
  CANCELLED: { label: 'Serviço cancelado', color: colors.category.coral, icon: CircleX },
};

/** Same, noting when the professional finished and the client still has to confirm. */
export function bookingStatusFor(b: { status: BookingStatus; completedByProAt?: string | null }): StatusStyle {
  if (b.status === 'IN_PROGRESS' && b.completedByProAt)
    return { ...bookingStatusStyle.IN_PROGRESS, label: 'Aguardando confirmação do cliente' };
  return bookingStatusStyle[b.status];
}

/** Status of a quote the professional sent, as listed in "Trabalho". */
export const quoteStatusStyle: Record<QuoteStatus, StatusStyle> = {
  SENT: { label: 'Aguardando resposta do cliente', color: colors.yellow },
  PAUSED: { label: 'Pausado (agenda cheia)', color: colors.lavender },
  ACCEPTED: { label: 'Orçamento aceito', color: colors.successSoft, icon: CircleCheck },
  REJECTED: { label: 'Orçamento recusado', color: colors.category.coral, icon: CircleX },
  WITHDRAWN: { label: 'Você retirou o orçamento', color: colors.lavender, icon: CircleX },
  EXPIRED: { label: 'O horário passou. Mande um novo', color: colors.category.coral },
};

/** Same, noting when the order closed before the client chose. */
export function quoteStatusFor(q: { status: QuoteStatus; order: { status: OrderStatus } }): StatusStyle {
  if (q.status === 'EXPIRED' && q.order.status !== 'OPEN' && q.order.status !== 'NEGOTIATING')
    return { label: 'O horário passou', color: colors.lavender };
  const waiting = q.status === 'SENT' || q.status === 'PAUSED';
  if (waiting && (q.order.status === 'CANCELLED' || q.order.status === 'EXPIRED'))
    return { label: 'Pedido encerrado', color: colors.category.coral, icon: CircleX };
  return quoteStatusStyle[q.status];
}

/**
 * An order as the professional sees it: about their own quote ("Aguardando resposta do cliente", "Orçamento aceito"...),
 * never the client's "Aguardando orçamentos".
 */
export function orderStatusForPro(o: {
  status: OrderStatus;
  myQuote: { status: QuoteStatus } | null;
  declinedAt?: string | null;
}): StatusStyle {
  if (o.declinedAt) return { label: 'Você recusou este pedido', color: colors.category.coral, icon: CircleX };
  if (o.myQuote) return quoteStatusFor({ status: o.myQuote.status, order: { status: o.status } });
  if (o.status === 'OPEN' || o.status === 'NEGOTIATING') return { label: 'Aberto para orçamentos', color: colors.yellow };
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
