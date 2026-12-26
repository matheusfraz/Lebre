import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/types/auth-user';
import { PrismaService } from '../../database/prisma.service';
import { NoShowsService } from '../bookings/no-shows.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminActionsService } from './admin-actions.service';
import type { DecideNoShowDto, ListNoShowsDto } from './dto/no-show.dto';

const MAX_MESSAGES = 200;

const person = {
  select: {
    id: true,
    name: true,
    email: true,
    phone: true,
    createdAt: true,
    deletedAt: true,
    professional: { select: { city: true, state: true } },
  },
} as const;

type Person = { professional: { city: string; state: string } | null };
const withCityLabel = <T extends Person>({ professional, ...p }: T) => ({
  ...p,
  professional: professional && { city: `${professional.city}, ${professional.state}` },
});

/** "Não veio" answered with "Eu fui": the two say different things, so a person decides. */
@Injectable()
export class AdminNoShowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly noShows: NoShowsService,
    private readonly notifications: NotificationsService,
    private readonly actions: AdminActionsService,
  ) {}

  /**
   * The contested ones waiting for a decision (oldest first), or the last decided ones. Each says how many no-shows the
   * client reported that a professional contested, and how many of those were dismissed, so repeat cases stand out.
   */
  async list({ status = 'OPEN' }: ListNoShowsDto) {
    const open = status === 'OPEN';
    const rows = await this.prisma.incident.findMany({
      where: { type: 'NO_SHOW', ...(open ? { status: 'CONTESTED' } : { reviewedAt: { not: null } }) },
      orderBy: open ? { contestedAt: 'asc' } : { reviewedAt: 'desc' },
      take: open ? 200 : 50,
      include: {
        professional: { select: { user: person } },
        booking: {
          select: {
            id: true,
            scheduledStart: true,
            createdAt: true,
            completedByProAt: true,
            notDoneAt: true,
            client: person,
            quote: { select: { amountCents: true } },
            order: { select: { description: true, category: { select: { name: true } } } },
          },
        },
      },
    });
    const clientIds = [...new Set(rows.map((r) => r.booking.client.id))];
    const contested = await this.prisma.incident.findMany({
      where: { type: 'NO_SHOW', contestedAt: { not: null }, booking: { clientId: { in: clientIds } } },
      select: { status: true, booking: { select: { clientId: true } } },
    });
    return rows.map(({ booking, professional, ...r }) => {
      const { client, ...service } = booking;
      const ofClient = contested.filter((c) => c.booking.clientId === client.id);
      return {
        ...r,
        service,
        professional: withCityLabel(professional.user),
        client: withCityLabel(client),
        contestedByClient: ofClient.length,
        dismissedByClient: ofClient.filter((c) => c.status === 'DISMISSED').length,
      };
    });
  }

  /**
   * What the two wrote to each other since the order was made, only for a contested no-show. Every opening is on the
   * admin history, as with the documents (LGPD).
   */
  async messages(admin: AuthUser, id: string) {
    const noShow = await this.prisma.incident.findFirst({
      where: { id, type: 'NO_SHOW', contestedAt: { not: null } },
      include: { booking: { select: { clientId: true, order: { select: { createdAt: true } } } } },
    });
    if (!noShow) throw new NotFoundException('Contested no-show not found');
    const { booking, professionalId } = noShow;
    const messages = await this.prisma.message.findMany({
      where: {
        conversation: { clientId: booking.clientId, professionalId },
        createdAt: { gte: booking.order.createdAt },
      },
      orderBy: { createdAt: 'desc' },
      take: MAX_MESSAGES,
      select: { id: true, authorId: true, text: true, photoPath: true, event: true, createdAt: true },
    });
    await this.actions.record({
      admin,
      action: 'no_show.chat_opened',
      targetType: 'incident',
      targetId: id,
      subjectId: professionalId,
    });
    return messages.reverse().map(({ photoPath, authorId, ...m }) => ({
      ...m,
      hasPhoto: photoPath !== null,
      by: authorId === booking.clientId ? ('client' as const) : ('professional' as const),
    }));
  }

  /** Decides a contested no-show: it counts (and may suspend the professional) or it does not. The professional is told. */
  async decide(admin: AuthUser, id: string, dto: DecideNoShowDto) {
    const decided = await this.prisma.$transaction(async (tx) => {
      const noShow = await tx.incident.findFirst({ where: { id, type: 'NO_SHOW' } });
      if (!noShow) throw new NotFoundException('No-show not found');
      const note = dto.note?.trim() || undefined;
      const ended = await this.noShows.settle(
        noShow,
        'CONTESTED',
        { status: dto.status, reviewerId: admin.id, reviewedAt: new Date(), resolutionNote: note },
        tx,
      );
      if (!ended) throw new ConflictException('No-show already decided');
      const counts = dto.status === 'CONFIRMED';
      await this.notifications.enqueue(
        [noShow.professionalId],
        {
          type: 'booking.no_show_decided',
          title: counts ? 'A falta foi mantida' : 'A falta foi retirada',
          body: counts
            ? 'Analisamos sua contestação, e a falta conta'
            : 'Analisamos sua contestação, e a falta não conta. Você pode avaliar o cliente',
          data: { bookingId: noShow.bookingId },
        },
        tx,
      );
      await this.actions.record(
        {
          admin,
          action: counts ? 'no_show.confirmed' : 'no_show.dismissed',
          targetType: 'incident',
          targetId: id,
          subjectId: noShow.professionalId,
          note,
        },
        tx,
      );
      return tx.incident.findUniqueOrThrow({ where: { id } });
    });
    this.notifications.sendSoon();
    return decided;
  }
}
