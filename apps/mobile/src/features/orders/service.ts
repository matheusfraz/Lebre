import type { BookingSummary, OrderType } from '@lebre/shared';

/** The path of an order, on top of its screen and of the screen of its service. */
export const stepsOf = (type: OrderType) => ['Pedido', type === 'DIRECT' ? 'Resposta' : 'Escolha', 'Agendado', 'Concluído'];

/**
 * The service of an order: booked, completed, or cancelled by the client, which ends the order too. One that the
 * professional cancelled or missed is left out: the order looks for someone again.
 */
export const serviceOf = (orderId: string, bookings: BookingSummary[]) =>
  bookings.find(
    (b) =>
      b.orderId === orderId &&
      (b.status === 'SCHEDULED' || b.status === 'COMPLETED' || (b.status === 'CANCELLED' && b.cancelledById === b.clientId)),
  );
