import { Injectable } from '@nestjs/common';
import type { Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { ConversationsService } from '../conversations/conversations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { reopenIfNoQuotes } from '../quotes/reopen-order';
import { cancelledFor } from './cancelled-for';

const ACTIVE_ORDER = ['OPEN', 'NEGOTIATING'] as const;
const ACTIVE_QUOTE = ['SENT', 'PAUSED'] as const;

type Note = { users: string[]; message: unknown };

/** What the other side reads when an account stops: on the order, in the notification and in the chat. */
export interface ClosingWords {
  /** Reason of the cancelled order. */
  orderReason: string;
  orderBody: string;
  orderNote: string;
  quoteNote: string;
  directReason: string;
  directTitle: string;
  directNote: string;
}

export const ACCOUNT_DELETED: ClosingWords = {
  orderReason: 'Conta excluída',
  orderBody: 'O cliente excluiu a conta.',
  orderNote: 'Pedido cancelado: o cliente excluiu a conta.',
  quoteNote: 'Orçamento retirado: o profissional excluiu a conta.',
  directReason: 'O profissional excluiu a conta.',
  directTitle: 'O profissional não está mais no Lebre',
  directNote: 'O profissional excluiu a conta e não pode atender este pedido.',
};

/** Suspended or banned. The other side is not told so: only that this person cannot go on. */
export const ACCOUNT_STOPPED: ClosingWords = {
  orderReason: 'O cliente não pode continuar com este pedido.',
  orderBody: 'O cliente não pode continuar com este pedido.',
  orderNote: 'Pedido cancelado: o cliente não pode continuar com ele.',
  quoteNote: 'Orçamento retirado: o profissional não pode atender agora.',
  directReason: 'O profissional não pode atender agora.',
  directTitle: 'O profissional não pode atender este pedido',
  directNote: 'O profissional não pode atender este pedido agora.',
};

/**
 * Closes what a person still has open when their account stops (deleted, suspended or banned): their open orders are
 * cancelled, their active quotes withdrawn and the direct orders waiting for them refused, each with a note in the
 * chat. Booked services are not touched here. Runs inside the caller's transaction, which emits the notes once it commits.
 */
@Injectable()
export class OpenWorkService {
  constructor(
    private readonly conversations: ConversationsService,
    private readonly notifications: NotificationsService,
  ) {}

  async close(tx: Tx, userId: string, words: ClosingWords): Promise<Note[]> {
    return [...(await this.closeClientOrders(tx, userId, words)), ...(await this.closeProfessionalWork(tx, userId, words))];
  }

  /** The person's open orders are cancelled, with a note to the professionals who were answering them. */
  private async closeClientOrders(tx: Tx, userId: string, words: ClosingWords): Promise<Note[]> {
    const notes: Note[] = [];
    const orders = await tx.order.findMany({ where: { clientId: userId, status: { in: [...ACTIVE_ORDER] } }, select: { id: true } });
    for (const { id } of orders) {
      await RowLocks.order(tx, id);
      const order = await tx.order.findUniqueOrThrow({ where: { id } });
      if (!ACTIVE_ORDER.includes(order.status as (typeof ACTIVE_ORDER)[number])) continue;
      const quoted = await tx.quote.findMany({
        where: { orderId: id, status: { in: [...ACTIVE_QUOTE] } },
        select: { professionalId: true },
      });
      await tx.quote.updateMany({ where: { orderId: id, status: { in: [...ACTIVE_QUOTE] } }, data: { status: 'REJECTED' } });
      await tx.order.update({
        where: { id },
        data: { status: 'CANCELLED', nextStageAt: null, expiresAt: null, cancelReason: words.orderReason, cancelledAt: new Date() },
      });
      await this.notifications.enqueue(
        cancelledFor(order, quoted),
        { type: 'order.cancelled', title: 'Pedido cancelado', body: words.orderBody, data: { orderId: id } },
        tx,
      );
      const professionals = new Set([
        ...(order.targetProfessionalId ? [order.targetProfessionalId] : []),
        ...quoted.map((q) => q.professionalId),
      ]);
      for (const professionalId of professionals) {
        notes.push(
          await this.conversations.postEvent(tx, {
            clientId: userId,
            professionalId,
            authorId: userId,
            event: 'ORDER_CANCELLED',
            text: words.orderNote,
            orderId: id,
          }),
        );
      }
    }
    return notes;
  }

  /** As a professional: active quotes are withdrawn and direct orders waiting for an answer are refused. */
  private async closeProfessionalWork(tx: Tx, userId: string, words: ClosingWords): Promise<Note[]> {
    const notes: Note[] = [];
    const quotes = await tx.quote.findMany({
      where: { professionalId: userId, status: { in: [...ACTIVE_QUOTE] } },
      select: { id: true, orderId: true, order: { select: { clientId: true } } },
    });
    for (const quote of quotes) {
      await RowLocks.order(tx, quote.orderId);
      const changed = await tx.quote.updateMany({
        where: { id: quote.id, status: { in: [...ACTIVE_QUOTE] } },
        data: { status: 'WITHDRAWN' },
      });
      if (changed.count === 0) continue;
      // Same as a withdrawn quote: with no quote left the order is open again.
      await reopenIfNoQuotes(tx, quote.orderId);
      notes.push(
        await this.conversations.postEvent(tx, {
          clientId: quote.order.clientId,
          professionalId: userId,
          authorId: userId,
          event: 'QUOTE_WITHDRAWN',
          text: words.quoteNote,
          orderId: quote.orderId,
        }),
      );
    }

    const direct = await tx.order.findMany({
      where: { type: 'DIRECT', targetProfessionalId: userId, status: 'OPEN' },
      select: { id: true },
    });
    for (const { id } of direct) {
      await RowLocks.order(tx, id);
      const order = await tx.order.findUniqueOrThrow({ where: { id } });
      if (order.status !== 'OPEN') continue;
      // Like a refusal: the client can open the order to everyone or cancel it.
      await tx.order.update({
        where: { id },
        data: { status: 'EXPIRED', expiresAt: null, declinedAt: new Date(), declineReason: words.directReason },
      });
      await this.notifications.enqueue(
        [order.clientId],
        {
          type: 'order.direct_declined',
          title: words.directTitle,
          body: 'Abra o pedido para todos os profissionais ou cancele',
          data: { orderId: id },
        },
        tx,
      );
      notes.push(
        await this.conversations.postEvent(tx, {
          clientId: order.clientId,
          professionalId: userId,
          authorId: userId,
          event: 'ORDER_DECLINED',
          text: words.directNote,
          orderId: id,
        }),
      );
    }
    return notes;
  }
}
