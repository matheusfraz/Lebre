import type { BookingStatus, OrderStatus, Urgency } from '@lebre/shared';
import { colors } from '@/theme';

export const urgencyLabel: Record<Urgency, string> = {
  WITHIN_24H: 'Em até 24h',
  WITHIN_7D: 'Nesta semana',
  WITHIN_30D: 'Neste mês',
};

export const orderStatus: Record<OrderStatus, { label: string; color: string }> = {
  OPEN: { label: 'Aguardando orçamentos', color: colors.yellow },
  NEGOTIATING: { label: 'Recebendo orçamentos', color: colors.yellow },
  CLOSED: { label: 'Profissional escolhido', color: colors.category.mint },
  IN_PROGRESS: { label: 'Em serviço', color: colors.category.sky },
  COMPLETED: { label: 'Concluído', color: colors.category.mint },
  CANCELLED: { label: 'Cancelado', color: colors.category.white },
  EXPIRED: { label: 'Expirado', color: colors.category.coral },
};

/** Status label of an order, worded for direct orders ("Aguardando Carlos", "Carlos não respondeu"). */
export function orderStatusFor(order: {
  type: 'OPEN' | 'DIRECT';
  status: OrderStatus;
  targetProfessional: { user: { name: string | null } } | null;
}): { label: string; color: string } {
  if (order.type === 'DIRECT') {
    const name = firstName(order.targetProfessional?.user.name) || 'o profissional';
    if (order.status === 'OPEN') return { label: `Aguardando ${name} responder`, color: colors.yellow };
    if (order.status === 'NEGOTIATING') return { label: `${name} enviou um orçamento`, color: colors.yellow };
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
