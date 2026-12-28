import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { AppleAuthService, appleTokenContext } from '../../integrations/apple/apple-auth.service';
import { AsaasService } from '../../integrations/asaas/asaas.service';
import { EncryptionService } from '../../integrations/crypto/encryption.service';
import { SupabaseAuthAdminService } from '../../integrations/supabase/supabase-auth-admin.service';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { ConversationsService } from '../conversations/conversations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { cancelledFor } from '../orders/cancelled-for';
import { reopenIfNoQuotes } from '../quotes/reopen-order';

const ACTIVE_ORDER = ['OPEN', 'NEGOTIATING'] as const;
const ACTIVE_QUOTE = ['SENT', 'PAUSED'] as const;

type Note = { users: string[]; message: unknown };

/**
 * Replaces a deleted person's first name in a system note with "Usuário", only where the notes put it:
 * at the start ("Ana recusou o orçamento."), after "por " ("Pedido cancelado por Ana.") or at the end of
 * an expired direct order ("O prazo acabou sem resposta de Ana.").
 */
export function scrubName(text: string, first: string): string {
  const name = first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .replace(new RegExp(`^${name}(?= )`), 'Usuário')
    .replace(new RegExp(`(?<= por )${name}(?=\\.)`), 'Usuário')
    .replace(new RegExp(`(?<=sem resposta de )${name}(?=\\.$)`), 'Usuário');
}

/**
 * Account deletion (App Store and Google Play requirement), from Perfil > Conta > Excluir conta.
 *
 * Erased: name, e-mail, phone, profile photo, addresses (an address an order used keeps only the
 * neighborhood, the city and a point rounded to about 1 km), the CPF, the identity documents and selfie,
 * order photos, push devices, notifications, favorites and demand alerts, and the Supabase Auth sign-in,
 * so the same e-mail (or Google or Apple account) can start a new account. The professional subscription is
 * cancelled in Asaas, and a Sign in with Apple is revoked at Apple (App Store rule). Google's "connected apps"
 * entry is removed by the app, which holds the Google session.
 *
 * Kept, without name or photo: what the other side of a service also owns (orders they quoted, chats,
 * reviews, finished or cancelled services), marked with the person's `deletedAt` so the app shows
 * "Conta excluída", plus what the law requires (payment records, accepted terms, reports). Their first
 * name also leaves the system notes in the chat.
 *
 * Refused while there is a booked service: the other side counts on it, so it must be
 * finished or cancelled first. Open orders are cancelled, active quotes withdrawn and direct orders
 * waiting for this professional are refused, each with a note in the chat.
 */
@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly authAdmin: SupabaseAuthAdminService,
    private readonly asaas: AsaasService,
    private readonly apple: AppleAuthService,
    private readonly encryption: EncryptionService,
    private readonly conversations: ConversationsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  async deleteAccount(userId: string): Promise<void> {
    await this.assertNothingBooked(this.prisma, userId);

    // Stop the charges first: if Asaas fails, nothing was deleted and the person can try again.
    const subscription = await this.prisma.subscription.findUnique({ where: { professionalId: userId } });
    if (subscription?.asaasSubscriptionId) await this.asaas.cancelSubscription(subscription.asaasSubscriptionId);

    const files = await this.filesOf(userId);
    // Read before the erase, which clears it; revoked only once the deletion went through.
    const { appleRefreshToken } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { appleRefreshToken: true } });

    const notes = await this.prisma.$transaction(
      async (tx) => {
        const notes = [...(await this.closeClientOrders(tx, userId)), ...(await this.closeProfessionalWork(tx, userId))];
        // Every order and quote is closed now, so no new service can start: one booked since the first check stops it here.
        await this.assertNothingBooked(tx, userId);
        await this.erase(tx, userId);
        // Last, so a failure here rolls everything back and the person can try again.
        await this.authAdmin.deleteUser(userId);
        return notes;
      },
      { timeout: 30_000 },
    );

    this.notifications.sendSoon();
    this.conversations.emitMessages(notes);
    this.realtime.disconnectUser(userId);
    if (appleRefreshToken) await this.revokeApple(userId, appleRefreshToken);
    // The rows no longer point at these files; a failure here only leaves orphan files, so it is logged.
    await Promise.all([this.storage.remove('public', files.public), this.storage.remove('private', files.private)]).catch((error) =>
      this.logger.error(`Files of deleted account ${userId} were not removed: ${error}`),
    );
  }

  private async assertNothingBooked(tx: Tx, userId: string): Promise<void> {
    const booked = await tx.booking.count({
      where: { OR: [{ clientId: userId }, { professionalId: userId }], status: 'SCHEDULED' },
    });
    if (booked > 0) throw new ConflictException('Finish or cancel your booked services before deleting the account');
  }

  /**
   * The Lebre leaves the person's Apple account ("Sign in with Apple" list). A failure is logged and does
   * not undo the deletion: the Supabase sign-in is gone anyway, so the old Apple link opens nothing.
   */
  private async revokeApple(userId: string, encrypted: string): Promise<void> {
    try {
      await this.apple.revoke(this.encryption.decrypt(encrypted, appleTokenContext(userId)));
    } catch (error) {
      this.logger.error(`Apple sign-in of deleted account ${userId} was not revoked: ${String(error)}`);
    }
  }

  private async filesOf(userId: string) {
    const [user, verifications, orderPhotos] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { photoPath: true } }),
      this.prisma.verification.findMany({
        where: { professionalId: userId, filesDeletedAt: null },
        select: { documentFrontPath: true, documentBackPath: true, selfiePath: true },
      }),
      this.prisma.orderPhoto.findMany({ where: { order: { clientId: userId } }, select: { path: true } }),
    ]);
    return {
      public: user.photoPath ? [user.photoPath] : [],
      private: [
        ...verifications.flatMap((v) => [v.documentFrontPath, v.documentBackPath, v.selfiePath]),
        ...orderPhotos.map((p) => p.path),
      ],
    };
  }

  /** The person's open orders are cancelled, with a note to the professionals who were answering them. */
  private async closeClientOrders(tx: Tx, userId: string): Promise<Note[]> {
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
        data: { status: 'CANCELLED', nextStageAt: null, expiresAt: null, cancelReason: 'Conta excluída', cancelledAt: new Date() },
      });
      await this.notifications.enqueue(
        cancelledFor(order, quoted),
        { type: 'order.cancelled', title: 'Pedido cancelado', body: 'O cliente excluiu a conta.', data: { orderId: id } },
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
            text: 'Pedido cancelado: o cliente excluiu a conta.',
            orderId: id,
          }),
        );
      }
    }
    return notes;
  }

  /** As a professional: active quotes are withdrawn and direct orders waiting for an answer are refused. */
  private async closeProfessionalWork(tx: Tx, userId: string): Promise<Note[]> {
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
          text: 'Orçamento retirado: o profissional excluiu a conta.',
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
        data: { status: 'EXPIRED', expiresAt: null, declinedAt: new Date(), declineReason: 'O profissional excluiu a conta.' },
      });
      await this.notifications.enqueue(
        [order.clientId],
        {
          type: 'order.direct_declined',
          title: 'O profissional não está mais no Lebre',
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
          text: 'O profissional excluiu a conta e não pode atender este pedido.',
          orderId: id,
        }),
      );
    }
    return notes;
  }

  private async erase(tx: Tx, userId: string): Promise<void> {
    const now = new Date();
    // System notes the person caused carry their first name ("Pedido cancelado por Ana."): it becomes
    // "Usuário", the same word the notes use for someone without a name. What they typed in the chat stays.
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
    const first = user.name?.trim().split(/\s+/)[0];
    if (first) {
      const notes = await tx.message.findMany({
        where: {
          event: { not: null },
          OR: [{ authorId: userId }, { event: 'ORDER_EXPIRED', conversation: { professionalId: userId } }],
        },
        select: { id: true, text: true },
      });
      for (const note of notes) {
        const text = note.text ? scrubName(note.text, first) : note.text;
        if (text !== note.text) await tx.message.update({ where: { id: note.id }, data: { text } });
      }
    }
    await tx.device.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.demandAlert.deleteMany({ where: { clientId: userId } });
    await tx.favoriteProfessional.deleteMany({ where: { OR: [{ clientId: userId }, { professionalId: userId }] } });
    // Blocks made or received: a deleted account cannot be contacted anyway, and it leaves the other's list.
    await tx.block.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
    await tx.orderPhoto.deleteMany({ where: { order: { clientId: userId } } });

    // Addresses no order used are deleted. The others stay linked to the order the professional sees,
    // reduced to the neighborhood, the city and a point rounded to 2 decimals (about 1 km).
    await tx.address.deleteMany({ where: { userId, orders: { none: {} } } });
    await tx.address.updateMany({
      where: { userId },
      data: { label: null, text: 'Endereço removido', complement: null, zipCode: null, isDefault: false },
    });
    await tx.$executeRaw`UPDATE addresses SET latitude = round(latitude::numeric, 2)::float8, longitude = round(longitude::numeric, 2)::float8 WHERE user_id = ${userId}::uuid`;

    // The profile stays (old orders, chats and reviews point at it) but leaves search and every list.
    await tx.professionalCategory.deleteMany({ where: { professionalId: userId } });
    await tx.orderVisibility.deleteMany({ where: { professionalId: userId } });
    await tx.professionalProfile.updateMany({
      where: { userId },
      data: { status: 'SUSPENDED', description: null, cpfEncrypted: null, cpfHash: null, notifyNewOrders: false },
    });
    await tx.subscription.updateMany({
      where: { professionalId: userId },
      data: {
        status: 'CANCELLED',
        asaasSubscriptionId: null,
        billingMethod: null,
        nextChargeAt: null,
        activationStartedAt: null,
        accessUntil: null,
      },
    });
    await tx.verification.updateMany({ where: { professionalId: userId, filesDeletedAt: null }, data: { filesDeletedAt: now } });

    await tx.user.update({
      where: { id: userId },
      data: { name: null, phone: null, phoneVerifiedAt: null, email: null, appleRefreshToken: null, photoPath: null, deletedAt: now },
    });
  }
}
