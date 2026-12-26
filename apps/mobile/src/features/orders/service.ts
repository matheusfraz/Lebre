import type { BookingSummary, OrderType } from '@lebre/shared';

/** The path of an order, on top of its screen and of the screen of its service. */
export const stepsOf = (type: OrderType) => ['Pedido', type === 'DIRECT' ? 'Resposta' : 'Escolha', 'Agendado', 'Iniciado', 'Concluído'];

/**
 * Whether a service belongs to the order as it is now. A reopened order starts over: the service that was cancelled or did
 * not start stays in the history, and no longer speaks for it.
 */
export const isCurrentService = (order: { waveStartedAt?: string }, service: { createdAt: string }) =>
  !order.waveStartedAt || service.createdAt >= order.waveStartedAt;

/** The service of an order, from the accepted quote on: booked, under way or how it ended. */
export const serviceOf = (order: { id: string; waveStartedAt?: string }, bookings: BookingSummary[]) =>
  bookings.find((b) => b.orderId === order.id && isCurrentService(order, b));
