import type { BookingStatus, OrderStatus, QuoteStatus, Urgency } from '@lebre/shared';
import { CircleCheck, CircleX, type LucideIcon } from 'lucide-react-native';
import { colors } from '@/theme';

export const urgencyLabel: Record<Urgency, string> = {
  WITHIN_24H: 'Em até 24h',
  WITHIN_7D: 'Nesta semana',
  WITHIN_30D: 'Neste mês',
};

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
}): StatusStyle {
  if (order.type === 'DIRECT') {
    const name = firstName(order.targetProfessional?.user.name) || 'o profissional';
    if (order.status === 'OPEN') return { label: `Aguardando ${name} responder`, color: colors.yellow };
    if (order.status === 'NEGOTIATING') return { label: `${name} enviou um orçamento`, color: colors.yellow };
    if (order.status === 'EXPIRED' && order.declinedAt) return { label: `${name} não pode atender`, color: colors.category.coral };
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
  if (b.status === 'IN_PROGRESS' && b.completedByProAt) return { ...bookingStatusStyle.IN_PROGRESS, label: 'Aguardando confirmação do cliente' };
  return bookingStatusStyle[b.status];
}

/** Status of a quote the professional sent, as listed in "Trabalho". */
export const quoteStatusStyle: Record<QuoteStatus, StatusStyle> = {
  SENT: { label: 'Aguardando resposta do cliente', color: colors.yellow },
  PAUSED: { label: 'Pausado (agenda cheia)', color: colors.lavender },
  ACCEPTED: { label: 'Orçamento aceito', color: colors.successSoft, icon: CircleCheck },
  REJECTED: { label: 'Orçamento recusado', color: colors.category.coral, icon: CircleX },
  WITHDRAWN: { label: 'Você retirou o orçamento', color: colors.lavender, icon: CircleX },
};

/** Same, noting when the order closed before the client chose. */
export function quoteStatusFor(q: { status: QuoteStatus; order: { status: OrderStatus } }): StatusStyle {
  const waiting = q.status === 'SENT' || q.status === 'PAUSED';
  if (waiting && (q.order.status === 'CANCELLED' || q.order.status === 'EXPIRED')) return { label: 'Pedido encerrado', color: colors.category.coral, icon: CircleX };
  return quoteStatusStyle[q.status];
}

/**
 * An order as the professional sees it: about their own quote ("Aguardando resposta do cliente", "Orçamento aceito"...),
 * never the client's "Aguardando orçamentos".
 */
export function orderStatusForPro(o: { status: OrderStatus; myQuote: { status: QuoteStatus } | null; declinedAt?: string | null }): StatusStyle {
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
