import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService, type Tx } from '../../database/prisma.service';
import type { Incident } from '../../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service';
import { CapacityService } from '../professionals/capacity.service';

/** Until when the professional can answer "Eu fui". */
export const contestUntil = (noShow: { createdAt: Date }) => new Date(noShow.createdAt.getTime() + BusinessRules.NO_SHOW_CONTEST_MS);

/**
 * What a "Não veio" does to the professional. The client's word alone never counts: they have 24 h to say they went.
 * Not answered, it counts. Contested, it waits for the admin panel, and counts only if the admin says so.
 */
@Injectable()
export class NoShowsService {
  private readonly logger = new Logger(NoShowsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly capacity: CapacityService,
    private readonly notifications: NotificationsService,
  ) {}

  /** "Eu fui": the no-show stops counting until the admin panel decides. */
  async contest(pro: AuthUser, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId }, select: { professionalId: true } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.professionalId !== pro.id) throw new ForbiddenException('Not your booking');
    // In one statement, so it cannot cross with the job that makes an unanswered no-show count.
    const contested = await this.prisma.incident.updateMany({
      where: { bookingId, type: 'NO_SHOW', status: 'OPEN' },
      data: { status: 'CONTESTED', contestedAt: new Date() },
    });
    if (contested.count === 0) throw new ConflictException('Esta falta não pode mais ser contestada.');
    return { status: 'CONTESTED' as const };
  }

  /** Scheduled: no-shows the professional did not contest in time count. One that fails is logged and does not hold the others. */
  async processUnanswered(): Promise<number> {
    const due = await this.prisma.incident.findMany({
      where: { type: 'NO_SHOW', status: 'OPEN', createdAt: { lte: new Date(Date.now() - BusinessRules.NO_SHOW_CONTEST_MS) } },
      take: 500,
    });
    let counted = 0;
    for (const noShow of due) {
      try {
        if (await this.prisma.$transaction((tx) => this.settle(noShow, 'OPEN', { status: 'CONFIRMED' }, tx))) counted++;
      } catch (error) {
        this.logger.error(`No-show ${noShow.id} was not settled`, error instanceof Error ? error.stack : String(error));
      }
    }
    if (counted) this.notifications.sendSoon();
    return counted;
  }

  /**
   * Ends a no-show, if it still stands as expected (`from`): it counts (CONFIRMED) or not (DISMISSED). One that counts
   * may suspend the professional. Answers whether it was ended now. The caller sends the notices after the commit.
   */
  async settle(
    noShow: Incident,
    from: 'OPEN' | 'CONTESTED',
    result: { status: 'CONFIRMED' | 'DISMISSED'; reviewerId?: string; reviewedAt?: Date; resolutionNote?: string },
    tx: Tx,
  ): Promise<boolean> {
    // Two no-shows of the same professional ending at once: the second one sees the first when it counts them.
    await this.capacity.lock(noShow.professionalId, tx);
    const ended = await tx.incident.updateMany({ where: { id: noShow.id, status: from }, data: result });
    if (ended.count === 0) return false;
    if (result.status === 'CONFIRMED') await this.suspendIfRepeated(noShow.professionalId, tx);
    return true;
  }

  /** Two different clients in 30 days: the same client alone never suspends anyone. */
  private async suspendIfRepeated(professionalId: string, tx: Tx): Promise<void> {
    const recent = await tx.incident.findMany({
      where: {
        professionalId,
        type: 'NO_SHOW',
        status: 'CONFIRMED',
        createdAt: { gte: new Date(Date.now() - BusinessRules.NO_SHOW_WINDOW_MS) },
      },
      select: { booking: { select: { clientId: true } } },
    });
    if (new Set(recent.map((i) => i.booking.clientId)).size < BusinessRules.NO_SHOWS_TO_SUSPEND) return;
    await tx.professionalProfile.update({
      where: { userId: professionalId },
      data: { suspendedUntil: new Date(Date.now() + BusinessRules.SUSPENSION_MS) },
    });
    await this.notifications.enqueue(
      [professionalId],
      {
        type: 'professional.suspended',
        title: 'Você foi suspenso por 7 dias',
        body: 'Duas faltas em 30 dias tiram você dos pedidos abertos',
        data: {},
      },
      tx,
    );
  }
}
