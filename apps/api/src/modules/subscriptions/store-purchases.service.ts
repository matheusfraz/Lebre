import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import type { Store, StorePurchase, Subscription } from '../../generated/prisma/client.js';
import { AppStoreService } from '../../integrations/stores/app-store.service';
import { GooglePlayService } from '../../integrations/stores/google-play.service';
import {
  productOf,
  STORE_PRODUCT_IDS,
  StoreUnavailableError,
  StoreVerificationError,
  type StoreNotification,
  type StorePurchaseState,
  type StoreRef,
} from '../../integrations/stores/store.types';
import { NotificationsService } from '../notifications/notifications.service';
import type { StorePurchaseDto } from './dto/store-purchase.dto';
import { buyAgainAt, canBuyNow, storeAccess, thirtyDaysFrom } from './store-access';
import { subscriptionInGoodStanding } from './standing';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Google gives the money back after 3 days without the acknowledgement: later than this there is nothing to tell. */
const ACKNOWLEDGE_DAYS = 3;

/** What is kept of a notification: which purchase to ask the store about, never the rest of it. */
interface StoredEvent {
  ref: StoreRef;
  refundedChargeId?: string;
}

/** The state with the moment it was asked for: with two at once, the newer answer wins. */
type Answer = StorePurchaseState & { askedAt: Date };

interface Applied {
  professionalId: string;
  event: 'overdue' | 'pix_paid' | null;
  /** The account exists: a purchase of a deleted one is not acknowledged, and Google gives the money back. */
  delivered: boolean;
}

/**
 * The subscription bought in the App Store or in Google Play, the same way on both: the month that renews, and 30 days
 * bought once (which is what Pix can pay in the stores).
 *
 * Money safety:
 * - Nothing the phone or a notification says is taken as true: it only names a purchase, and the store is asked for its
 *   state. A notice that is late, repeated or out of order is therefore harmless.
 * - A purchase belongs to one professional: it carries the id of their subscription (`accountToken`), and its id in the
 *   store is unique here. Another account that sends it is refused.
 * - A purchase already paid is never refused for the date or for another one running: its days start after the ones
 *   already paid. What can be bought is decided before, in `forApp`.
 * - Each charge is one payment row, by its id in the store.
 */
@Injectable()
export class StorePurchasesService {
  private readonly logger = new Logger(StorePurchasesService.name);
  private readonly testers: string[];

  constructor(
    private readonly prisma: PrismaService,
    private readonly appStore: AppStoreService,
    private readonly googlePlay: GooglePlayService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {
    // The App Review account has to see the purchase working during the free period too.
    this.testers = [...(config.get<string>('STORE_TESTER_EMAILS') ?? '').split(','), config.get<string>('REVIEW_ACCOUNT_EMAIL') ?? '']
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
  }

  /** What the subscription screen needs to sell, and what was bought. The dates are checked here, never by the phone's clock. */
  forApp(subscription: Subscription & { purchases: StorePurchase[] }, email: string | null | undefined) {
    const { purchases } = subscription;
    const now = new Date();
    const open = subscription.trialEndsAt <= now || (!!email && this.testers.includes(email.toLowerCase()));
    const current =
      purchases.find((p) => p.renews && (p.status === 'PAID' || p.status === 'OVERDUE')) ??
      purchases
        .filter((p) => p.status === 'PAID' && p.expiresAt && p.expiresAt > now)
        .sort((a, b) => b.expiresAt!.getTime() - a.expiresAt!.getTime())[0];
    return {
      /** Goes with the purchase, so the API knows whose it is. */
      accountToken: subscription.id,
      products: STORE_PRODUCT_IDS,
      /** Whether the purchase works on each phone. */
      available: { ios: this.appStore.configured, android: this.googlePlay.configured },
      canBuy: open ? canBuyNow(subscription, purchases, now) : { MONTHLY: false, THIRTY_DAYS: false },
      buyAgainAt: open ? buyAgainAt(subscription, purchases, now) : null,
      /** Bought and not paid yet: a Pix still to be paid. */
      pending: purchases.some((p) => p.status === 'PENDING'),
      current: current
        ? { store: current.store, product: current.product, renews: current.renews, expiresAt: current.expiresAt, test: current.test }
        : null,
    };
  }

  /** A purchase the app got from its store, new or restored. The app finishes it in the store only after this answers. */
  async register(professionalId: string, dto: StorePurchaseDto): Promise<void> {
    const subscription = await this.prisma.subscription.findUnique({ where: { professionalId } });
    if (!subscription) throw new NotFoundException('Subscription not found');
    const ref = dto.store === 'APPLE' ? await this.appStore.readPurchase(dto.token) : googleRef(dto);
    const state = await this.fetch(ref);
    if (!state) throw new StoreVerificationError('the store does not know it');

    const ownerId = await this.ownerOf(state);
    if (ownerId && ownerId !== subscription.id) {
      // Bought in an account deleted since: the person who comes with it in the store keeps what they paid.
      const { professional } = await this.prisma.subscription.findUniqueOrThrow({
        where: { id: ownerId },
        select: { professional: { select: { user: { select: { deletedAt: true } } } } },
      });
      if (!professional.user.deletedAt) {
        throw new ConflictException({ message: 'This purchase belongs to another Lebre account', code: 'purchase_in_use' });
      }
    }
    await this.settle(subscription.id, state);
  }

  /** App Store Server Notifications V2. One that Apple did not sign is refused. */
  async appleNotification(body: unknown): Promise<void> {
    await this.receive('APPLE', await this.appStore.readNotification(body));
  }

  /** Google Play real-time notifications, pushed by Pub/Sub. One that Google did not sign for us is refused. */
  async googleNotification(authorization: string | undefined, body: unknown): Promise<void> {
    await this.receive('GOOGLE', await this.googlePlay.readNotification(authorization, body));
  }

  /** Stored first under the store's own id, so a repeated one does nothing and one that fails is tried again by the minute job. */
  private async receive(source: Store, notification: StoreNotification | null): Promise<void> {
    if (!notification?.ref) return;
    const { id, type, ref, refundedChargeId } = notification;
    const stored = await this.prisma.webhookEvent.createMany({
      data: [{ id, source, event: type, payload: { ref: { ...ref }, refundedChargeId } }],
      skipDuplicates: true,
    });
    if (stored.count) await this.processEvent(id);
  }

  /** Minute job: retries the notifications that failed. */
  async processPending(): Promise<number> {
    const pending = await this.prisma.webhookEvent.findMany({
      where: { source: { in: ['APPLE', 'GOOGLE'] }, status: 'PENDING', receivedAt: { lt: new Date(Date.now() - 30_000) } },
      orderBy: { receivedAt: 'asc' },
      select: { id: true },
      take: 50,
    });
    for (const event of pending) await this.processEvent(event.id);
    return pending.length;
  }

  private async processEvent(id: string): Promise<void> {
    try {
      const { payload } = await this.prisma.webhookEvent.findUniqueOrThrow({ where: { id } });
      await this.applyEvent(payload as unknown as StoredEvent);
      await this.prisma.webhookEvent.update({ where: { id }, data: { status: 'DONE', processedAt: new Date(), lastError: null } });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const { attempts } = await this.prisma.webhookEvent.update({
        where: { id },
        data: { attempts: { increment: 1 }, lastError: message.slice(0, 500) },
      });
      if (attempts >= BusinessRules.WEBHOOK_MAX_ATTEMPTS) {
        await this.prisma.webhookEvent.update({ where: { id }, data: { status: 'FAILED' } });
      }
      this.logger.error(`Store notification ${id} failed (attempt ${attempts}): ${message}`);
    }
  }

  private async applyEvent({ ref, refundedChargeId }: StoredEvent): Promise<void> {
    const state = await this.fetch(ref);
    if (!state) return;
    // 30 days given back are over; of a subscription, only that month's charge is known to be.
    if (refundedChargeId && state.product === 'THIRTY_DAYS') state.status = 'REFUNDED';
    if (refundedChargeId && state.charge?.id === refundedChargeId) state.charge.refunded = true;
    const ownerId = await this.ownerOf(state);
    if (!ownerId) {
      this.logger.warn(`${state.store} purchase (${state.product}) of nobody known, ignored`);
      return;
    }
    await this.settle(ownerId, state);
    if (refundedChargeId) {
      await this.prisma.payment.updateMany({
        where: { storeChargeId: chargeKey(state.store, refundedChargeId), subscriptionId: ownerId },
        data: { status: 'REFUNDED' },
      });
    }
  }

  /**
   * Every hour: asks the stores about what may have changed without them telling: a Pix still waiting, a month whose end
   * has passed, and purchases Google was not told about. Once a day (`all`), about everything still running, refunds included.
   */
  async refresh(all = false): Promise<number> {
    const now = new Date();
    // The 30 days, or a month that does not renew, are over.
    await this.prisma.subscription.updateMany({
      where: { status: 'PREPAID', nextChargeAt: null, accessUntil: { lte: now } },
      data: { status: 'CANCELLED' },
    });
    const rows = await this.prisma.storePurchase.findMany({
      where: all
        ? { OR: [{ status: { in: ['PENDING', 'OVERDUE'] } }, { status: 'PAID', expiresAt: { gt: new Date(now.getTime() - 2 * DAY_MS) } }] }
        : {
            OR: [
              { status: 'PENDING' },
              { product: 'MONTHLY', status: 'PAID', expiresAt: { lte: now } },
              {
                store: 'GOOGLE',
                status: 'PAID',
                acknowledged: false,
                createdAt: { gt: new Date(now.getTime() - ACKNOWLEDGE_DAYS * DAY_MS) },
              },
            ],
          },
      orderBy: { checkedAt: 'asc' },
      take: 500,
    });
    for (const row of rows) {
      try {
        const state = await this.fetch(row);
        if (state) await this.settle(row.subscriptionId, state);
      } catch (error) {
        this.logger.error(`Store purchase ${row.id} not checked: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return rows.length;
  }

  /**
   * Nothing more is charged by Google to this professional (account deleted or banned). Apple lets nobody but the person
   * cancel, in the iPhone settings: the app says so before the account is deleted.
   */
  async stopRenewals(professionalId: string): Promise<void> {
    const renewing = await this.prisma.storePurchase.findMany({
      where: { subscription: { professionalId }, store: 'GOOGLE', renews: true, status: { in: ['PAID', 'OVERDUE'] } },
    });
    for (const row of renewing) {
      await this.googlePlay.cancel(row.storeId);
      await this.prisma.storePurchase.update({ where: { id: row.id }, data: { renews: false } });
      await this.sync(row.subscriptionId);
    }
  }

  /** Whether a store charges this professional every month, now. */
  async renews(professionalId: string): Promise<boolean> {
    const count = await this.prisma.storePurchase.count({
      where: { subscription: { professionalId }, renews: true, status: { in: ['PAID', 'OVERDUE'] } },
    });
    return count > 0;
  }

  /** Writes the subscription row again from its purchases, when Asaas no longer charges it. */
  async sync(subscriptionId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await RowLocks.subscription(tx, subscriptionId);
      await this.writeAccess(tx, subscriptionId);
    });
  }

  private async fetch(ref: StoreRef): Promise<Answer | null> {
    const { store, product, storeId, test } = ref;
    const service = store === 'APPLE' ? this.appStore : this.googlePlay;
    if (!service.configured) throw new StoreUnavailableError();
    const askedAt = new Date();
    const state = await service.fetch({ store, product, storeId, test });
    return state && { ...state, askedAt };
  }

  /** Whose purchase it is: who already has it here, who the app said was buying, or who had the one it replaces. */
  private async ownerOf(state: StorePurchaseState): Promise<string | null> {
    const at = (storeId: string) =>
      this.prisma.storePurchase.findUnique({ where: { store_storeId: { store: state.store, storeId } }, select: { subscriptionId: true } });
    const known = await at(state.storeId);
    if (known) return known.subscriptionId;
    if (state.accountToken && UUID.test(state.accountToken)) {
      const subscription = await this.prisma.subscription.findUnique({ where: { id: state.accountToken }, select: { id: true } });
      if (subscription) return subscription.id;
    }
    return state.replaces ? ((await at(state.replaces))?.subscriptionId ?? null) : null;
  }

  /** Saves the state, then tells Google it was delivered and the professional what they need to know. */
  private async settle(subscriptionId: string, asked: Answer): Promise<void> {
    const applied = await this.prisma.$transaction((tx) => this.apply(tx, subscriptionId, asked));
    if (!applied) return;
    if (asked.needsAcknowledge && asked.status === 'PAID' && applied.delivered) {
      // A failure is tried again by the hourly job.
      await this.googlePlay
        .acknowledge(asked)
        .then(() =>
          this.prisma.storePurchase.update({
            where: { store_storeId: { store: asked.store, storeId: asked.storeId } },
            data: { acknowledged: true },
          }),
        )
        .catch((error: unknown) => this.logger.error(`Google purchase of ${subscriptionId} not acknowledged yet: ${String(error)}`));
    }
    await this.tell(applied, asked.store);
  }

  private async apply(tx: Tx, subscriptionId: string, state: Answer): Promise<Applied | null> {
    await RowLocks.subscription(tx, subscriptionId);
    const { professionalId, professional } = await tx.subscription.findUniqueOrThrow({
      where: { id: subscriptionId },
      include: { professional: { select: { user: { select: { deletedAt: true } } } } },
    });
    const key = { store_storeId: { store: state.store, storeId: state.storeId } };
    const before = await tx.storePurchase.findUnique({ where: key });
    // An answer older than the one saved, which waited here behind it.
    if (before && before.checkedAt > state.askedAt) return null;
    // Given back by Google: its state may not say so (see `applyEvent`), and it does not come back.
    const status = before?.status === 'REFUNDED' && state.store === 'GOOGLE' ? 'REFUNDED' : state.status;

    const times = await this.timesOf(tx, subscriptionId, state, before);
    const data = {
      subscriptionId,
      status,
      test: state.test,
      renews: state.renews && status !== 'REFUNDED',
      acknowledged: !state.needsAcknowledge,
      checkedAt: state.askedAt,
      overdueSince: status === 'OVERDUE' ? (before?.overdueSince ?? earliest(state.expiresAt, state.askedAt)) : null,
      ...times,
    };
    await tx.storePurchase.upsert({
      where: key,
      create: { ...data, store: state.store, product: state.product, storeId: state.storeId },
      update: data,
    });
    if (state.replaces) {
      await tx.storePurchase.updateMany({
        where: { store: state.store, storeId: state.replaces, status: { not: 'REFUNDED' } },
        data: { status: 'ENDED', renews: false },
      });
    }
    await this.recordCharge(tx, subscriptionId, state);

    // A deleted account stays closed; what the store still charged is on record above.
    if (professional.user.deletedAt) return { professionalId, event: null, delivered: false };
    const wasOverdue = before?.status === 'OVERDUE';
    await this.writeAccess(tx, subscriptionId);
    if (before && before.subscriptionId !== subscriptionId) await this.writeAccess(tx, before.subscriptionId);
    const event = status === 'OVERDUE' && !wasOverdue ? 'overdue' : status === 'PAID' && before?.status === 'PENDING' ? 'pix_paid' : null;
    return { professionalId, event, delivered: true };
  }

  /** When what was paid starts and ends. The store gives it for the month; the 30 days are counted once, when paid. */
  private async timesOf(tx: Tx, subscriptionId: string, state: StorePurchaseState, before: StorePurchase | null) {
    if (state.product === 'MONTHLY') {
      return state.status === 'PENDING' ? {} : { startsAt: before?.startsAt ?? state.paidAt, expiresAt: state.expiresAt };
    }
    if (state.status !== 'PAID' || before?.expiresAt) return {};
    const others = await tx.storePurchase.findMany({
      where: { subscriptionId, NOT: { store: state.store, storeId: state.storeId } },
    });
    return thirtyDaysFrom(state.paidAt ?? new Date(), others);
  }

  /** The row of the subscription, from its purchases. While Asaas charges it, the row is Asaas's to keep. */
  private async writeAccess(tx: Tx, subscriptionId: string): Promise<void> {
    const { purchases, ...subscription } = await tx.subscription.findUniqueOrThrow({
      where: { id: subscriptionId },
      include: { purchases: true, professional: { select: { user: { select: { deletedAt: true } } } } },
    });
    if (subscription.professional.user.deletedAt) return;
    const renewing = purchases.filter((p) => p.renews && (p.status === 'PAID' || p.status === 'OVERDUE')).length;
    if (renewing + (subscription.asaasSubscriptionId ? 1 : 0) > 1) {
      this.logger.error(`Subscription ${subscriptionId} is charged in more than one place: solve it with the professional`);
    }
    if (subscription.asaasSubscriptionId && subscriptionInGoodStanding(subscription)) return;
    const access = storeAccess(purchases, subscription.trialEndsAt);
    if (!access) return;
    // Over: until when it lasted stays on the row.
    await tx.subscription.update({
      where: { id: subscriptionId },
      data: access.status === 'CANCELLED' ? { ...access, accessUntil: lastEnd(purchases, subscription.accessUntil) } : access,
    });
  }

  private async recordCharge(tx: Tx, subscriptionId: string, { store, charge }: StorePurchaseState): Promise<void> {
    if (!charge) return;
    const storeChargeId = chargeKey(store, charge.id);
    const existing = await tx.payment.findUnique({ where: { storeChargeId } });
    if (existing) {
      const status = charge.refunded === null ? existing.status : charge.refunded ? 'REFUNDED' : 'CONFIRMED';
      if (status !== existing.status) await tx.payment.update({ where: { id: existing.id }, data: { status } });
      return;
    }
    const paidAt = charge.paidAt ?? new Date();
    const { plan } = await tx.subscription.findUniqueOrThrow({ where: { id: subscriptionId }, select: { plan: true } });
    const price = Number(this.config.get(plan === 'PLUS' ? 'SUBSCRIPTION_PRICE_PLUS' : 'SUBSCRIPTION_PRICE_STANDARD') ?? 0);
    await tx.payment.create({
      data: {
        subscriptionId,
        storeChargeId,
        amountCents: charge.amountCents ?? Math.round(price * 100),
        status: charge.refunded ? 'REFUNDED' : 'CONFIRMED',
        dueDate: paidAt,
        paidAt,
      },
    });
  }

  private async tell({ professionalId, event }: Applied, store: Store): Promise<void> {
    if (event === 'overdue') {
      await this.notifications.enqueue([professionalId], {
        type: 'subscription.payment_failed',
        title: 'Problema na cobrança',
        body: `${store === 'APPLE' ? 'A Apple' : 'O Google Play'} não conseguiu renovar sua assinatura. Confira sua forma de pagamento em até ${BusinessRules.OVERDUE_GRACE_DAYS} dias para continuar recebendo pedidos.`,
      });
    }
    if (event === 'pix_paid') {
      await this.notifications.enqueue([professionalId], {
        type: 'subscription.payment_received',
        title: 'Pagamento confirmado',
        body: 'Sua assinatura está ativa e você já recebe pedidos novos.',
      });
    }
  }
}

function googleRef(dto: StorePurchaseDto): StoreRef {
  const product = productOf(dto.productId);
  if (!product) throw new BadRequestException({ message: 'Not a Lebre subscription', code: 'invalid_purchase' });
  return { store: 'GOOGLE', product, storeId: dto.token, test: false };
}

const chargeKey = (store: Store, id: string) => `${store}:${id}`;

const earliest = (date: Date | null, other: Date) => (date && date < other ? date : other);

/** The last moment paid that already passed. A refund ends it now, not on the day it would have lasted to. */
function lastEnd(purchases: StorePurchase[], known: Date | null): Date | null {
  const now = Date.now();
  const ends = purchases
    .filter((p) => p.status !== 'REFUNDED')
    .map((p) => p.expiresAt?.getTime() ?? 0)
    .concat(known?.getTime() ?? 0)
    .filter((end) => end > 0 && end <= now);
  return ends.length ? new Date(Math.max(...ends)) : null;
}
