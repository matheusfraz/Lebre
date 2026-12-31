import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { AppleAuthService, appleTokenContext } from '../../integrations/apple/apple-auth.service';
import { AsaasService } from '../../integrations/asaas/asaas.service';
import { EncryptionService } from '../../integrations/crypto/encryption.service';
import { SupabaseAuthAdminService } from '../../integrations/supabase/supabase-auth-admin.service';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { ConversationsService } from '../conversations/conversations.service';
import { SUPPORT_EMAIL } from '../legal/legal-documents';
import { NotificationsService } from '../notifications/notifications.service';
import { endBilling } from '../subscriptions/end-billing';
import { StorePurchasesService } from '../subscriptions/store-purchases.service';
import { ACCOUNT_DELETED, OpenWorkService } from '../orders/open-work.service';
import { suspendedError } from '../sanctions/account-errors';
import { isSuspended } from '../sanctions/account-standing';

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
 * order, chat and work photos, push devices, notifications, favorites and demand alerts, and the Supabase Auth sign-in,
 * so the same e-mail (or Google or Apple account) can start a new account. The professional subscription is
 * cancelled in Asaas or Google Play (in the App Store only the person can), and a Sign in with Apple is revoked at Apple (App Store rule). Google's "connected apps"
 * entry is removed by the app, which holds the Google session.
 *
 * Kept, without name or photo: what the other side of a service also owns (orders they quoted, chats,
 * reviews, finished or cancelled services), marked with the person's `deletedAt` so the app shows
 * "Conta excluída", plus what the law requires (payment records, accepted terms, reports). Their first
 * name also leaves the system notes in the chat.
 *
 * Refused while there is a booked service: the other side counts on it, so it must be
 * finished or cancelled first. Open orders are cancelled, active quotes withdrawn and direct orders
 * waiting for this professional are refused, each with a note in the chat (`OpenWorkService`). Also refused while the
 * account is suspended: deleting it and signing up again would end the suspension.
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
    private readonly openWork: OpenWorkService,
    private readonly stores: StorePurchasesService,
  ) {}

  async deleteAccount(userId: string): Promise<void> {
    const { suspendedUntil } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { suspendedUntil: true } });
    if (suspendedUntil && isSuspended({ suspendedUntil }))
      throw suspendedError(suspendedUntil, `Até lá ela não pode ser excluída. Se precisar, escreva para ${SUPPORT_EMAIL}.`);
    await this.assertNothingBooked(this.prisma, userId);

    // Stop the charges first: if Asaas fails, nothing was deleted and the person can try again.
    const subscription = await this.prisma.subscription.findUnique({ where: { professionalId: userId } });
    if (subscription) await endBilling(this.asaas, subscription);
    await this.stores.stopRenewals(userId);

    const files = await this.filesOf(userId);
    // Read before the erase, which clears it; revoked only once the deletion went through.
    const { appleRefreshToken } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { appleRefreshToken: true } });

    const notes = await this.prisma.$transaction(
      async (tx) => {
        const notes = await this.openWork.close(tx, userId, ACCOUNT_DELETED);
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
    const [user, verifications, orderPhotos, chatPhotos, workPhotos] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { photoPath: true } }),
      this.prisma.verification.findMany({
        where: { professionalId: userId, filesDeletedAt: null },
        select: { documentFrontPath: true, documentBackPath: true, selfiePath: true },
      }),
      this.prisma.orderPhoto.findMany({ where: { order: { clientId: userId } }, select: { path: true } }),
      this.prisma.message.findMany({ where: { authorId: userId, photoPath: { not: null } }, select: { photoPath: true } }),
      this.prisma.workPhoto.findMany({ where: { professionalId: userId }, select: { photoPath: true, thumbPath: true } }),
    ]);
    return {
      public: [...(user.photoPath ? [user.photoPath] : []), ...workPhotos.flatMap((w) => [w.photoPath, w.thumbPath])],
      private: [
        ...verifications.flatMap((v) => [v.documentFrontPath, v.documentBackPath, v.selfiePath]),
        ...orderPhotos.map((p) => p.path),
        ...chatPhotos.map((m) => m.photoPath!),
      ],
    };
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
    // Photos sent in the chats: the message stays for the other side, without the picture.
    await tx.message.updateMany({ where: { authorId: userId, photoPath: { not: null }, text: null }, data: { text: 'Foto removida' } });
    await tx.message.updateMany({ where: { authorId: userId, photoPath: { not: null } }, data: { photoPath: null } });
    await tx.device.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.demandAlert.deleteMany({ where: { clientId: userId } });
    await tx.feedback.deleteMany({ where: { userId } });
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
    await tx.workPhoto.deleteMany({ where: { professionalId: userId } });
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
        chargeOnHold: false,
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
