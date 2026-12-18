import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ReportUserDto } from './dto/report-user.dto';

const ACTIVE_ORDER = ['OPEN', 'NEGOTIATING'] as const;
const ACTIVE_QUOTE = ['SENT', 'PAUSED'] as const;
const BOOKED = ['SCHEDULED', 'IN_PROGRESS'] as const;

/**
 * Blocking and reporting, from the "⋯" menu of someone's profile.
 *
 * A block works both ways: neither person can message, make a direct order to or quote the other, and
 * each leaves the other's search, favorites and open orders (see `blocks.ts`, used by those modules).
 * Their chat stays readable without a composer, reviews stay, and the blocked person is not told: no
 * notification and no note in the chat. Services already booked between them are not cancelled; the app
 * tells the blocker to cancel them with a reason, as usual.
 *
 * Reports go to the admin panel (`GET /admin/reports`) with a reason and an optional text, and can block
 * at the same time.
 */
@Injectable()
export class SafetyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Perfil > Conta > Usuários bloqueados, newest first. */
  async listBlocked(userId: string) {
    const blocks = await this.prisma.block.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, blocked: { select: { id: true, name: true, photoPath: true, deletedAt: true } } },
    });
    return blocks.map(({ createdAt, blocked: u }) => ({
      id: u.id,
      name: u.name,
      photoUrl: u.photoPath ? this.storage.publicUrl(u.photoPath) : null,
      deletedAt: u.deletedAt,
      blockedAt: createdAt,
    }));
  }

  /**
   * Blocks someone (again is fine). Answers how many services are still booked between the two, so the
   * app can say they were not cancelled.
   */
  async block(userId: string, targetId: string): Promise<{ blocked: true; bookedServices: number }> {
    if (userId === targetId) throw new BadRequestException('You cannot block yourself');
    const target = await this.prisma.user.count({ where: { id: targetId } });
    if (!target) throw new NotFoundException('User not found');

    await this.prisma.$transaction(async (tx) => {
      await tx.block.upsert({
        where: { blockerId_blockedId: { blockerId: userId, blockedId: targetId } },
        create: { blockerId: userId, blockedId: targetId },
        update: {},
      });
      // Each can be the client of the other.
      await this.separate(tx, { clientId: userId, professionalId: targetId, blockerId: userId });
      await this.separate(tx, { clientId: targetId, professionalId: userId, blockerId: userId });
    });

    const bookedServices = await this.prisma.booking.count({
      where: {
        status: { in: [...BOOKED] },
        OR: [
          { clientId: userId, professionalId: targetId },
          { clientId: targetId, professionalId: userId },
        ],
      },
    });
    return { blocked: true, bookedServices };
  }

  /** Undoing a block does not bring back what it closed (quotes, orders); only new contact is allowed again. */
  async unblock(userId: string, targetId: string): Promise<{ blocked: false }> {
    await this.prisma.block.deleteMany({ where: { blockerId: userId, blockedId: targetId } });
    return { blocked: false };
  }

  async report(userId: string, targetId: string, dto: ReportUserDto) {
    if (userId === targetId) throw new BadRequestException('You cannot report yourself');
    const target = await this.prisma.user.count({ where: { id: targetId } });
    if (!target) throw new NotFoundException('User not found');
    const report = await this.prisma.report.create({
      data: { authorId: userId, targetId, reason: dto.reason, details: dto.details?.trim() || null },
      select: { id: true, reason: true, status: true, createdAt: true },
    });
    const blocked = dto.block ? await this.block(userId, targetId) : null;
    return { report, blocked: !!blocked, bookedServices: blocked?.bookedServices ?? 0 };
  }

  /**
   * Ends what is still open between a client and a professional, without telling anyone:
   * the professional's active quotes on the client's orders are withdrawn, the client's open orders leave
   * the professional's list, and a direct order between them stops waiting. Booked services stay.
   */
  private async separate(tx: Tx, pair: { clientId: string; professionalId: string; blockerId: string }): Promise<void> {
    const { clientId, professionalId, blockerId } = pair;
    const orders = await tx.order.findMany({
      where: {
        clientId,
        status: { in: [...ACTIVE_ORDER] },
        OR: [
          { visibility: { some: { professionalId } } },
          { quotes: { some: { professionalId } } },
          { targetProfessionalId: professionalId },
        ],
      },
      select: { id: true },
    });

    for (const { id } of orders) {
      await RowLocks.order(tx, id);
      const order = await tx.order.findUniqueOrThrow({ where: { id } });
      if (!ACTIVE_ORDER.includes(order.status as (typeof ACTIVE_ORDER)[number])) continue;

      await tx.quote.updateMany({
        where: { orderId: id, professionalId, status: { in: [...ACTIVE_QUOTE] } },
        data: { status: 'WITHDRAWN' },
      });
      await tx.orderVisibility.deleteMany({ where: { orderId: id, professionalId } });

      if (order.type === 'DIRECT' && order.targetProfessionalId === professionalId) {
        if (blockerId === clientId) {
          // The client does not want this professional anymore: the order is simply cancelled.
          await tx.order.update({
            where: { id },
            data: { status: 'CANCELLED', nextStageAt: null, expiresAt: null, cancelledAt: new Date() },
          });
        } else {
          // The professional blocked the client: like a refusal without a reason (no ranking penalty), so
          // the client can open the order to everyone or cancel it. The notice does not mention the block.
          await tx.order.update({
            where: { id },
            data: { status: 'EXPIRED', expiresAt: null, declinedAt: new Date(), declineReason: null },
          });
          await this.notifications.enqueue(
            [clientId],
            {
              type: 'order.direct_declined',
              title: 'O profissional não pode atender este pedido',
              body: 'Abra o pedido para todos os profissionais ou cancele',
              data: { orderId: id },
            },
            tx,
          );
        }
        continue;
      }

      // Same as a withdrawn quote: with no quote left the order is open again for the others.
      const active = await tx.quote.count({ where: { orderId: id, status: { in: [...ACTIVE_QUOTE] } } });
      if (active === 0) await tx.order.updateMany({ where: { id, status: 'NEGOTIATING' }, data: { status: 'OPEN' } });
    }
  }
}
