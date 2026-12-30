import { Injectable, Logger } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import { notBlockedSql } from '../safety/blocks';
import { visibleReviewSql } from '../reviews/review-window';
import { hasCurrentQuoteSql } from '../quotes/stale-quote';
import { eligibleProfessional, inCity, score } from './ranking.sql';

interface Candidate {
  professional_id: string;
  score: number;
}

const START = BusinessRules.RANKING_STARTING_RATING;

/**
 * Decides which professionals see each open order:
 * wave 1 goes to the top 8 by score, wave 2 (after 2 h with fewer than 5 quotes)
 * goes to every eligible professional of the order's city.
 */
@Injectable()
export class RankingService {
  private readonly logger = new Logger(RankingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  /**
   * Eligible professionals for an order, best first, excluding who was told in this round (since `waveStartedAt`) and who
   * cannot quote it: a quote that still counts, or a refusal while it was direct. An order that comes back (renewed,
   * opened to everyone, or after a cancelled or missed service) starts a round, so who saw it before is told again.
   */
  async candidates(orderId: string, tx: Tx, limit?: number): Promise<Candidate[]> {
    return tx.$queryRaw<Candidate[]>`
      SELECT p.user_id AS professional_id, ${score} AS score
      FROM orders o
      JOIN addresses a ON a.id = o.address_id
      JOIN professional_categories pc ON pc.category_id = o.category_id
      JOIN professional_profiles p ON p.user_id = pc.professional_id
      JOIN subscriptions s ON s.professional_id = p.user_id
      LEFT JOIN professional_metrics m ON m.professional_id = p.user_id
      WHERE o.id = ${orderId}::uuid
        AND p.user_id <> o.client_id
        AND ${notBlockedSql(Prisma.sql`p.user_id`, Prisma.sql`o.client_id`)}
        AND ${eligibleProfessional}
        AND ${inCity(Prisma.sql`a.city_id`)}
        AND NOT EXISTS (
          SELECT 1 FROM order_visibility v
          WHERE v.order_id = o.id AND v.professional_id = p.user_id AND v.released_at >= o.wave_started_at
        )
        AND NOT (o.declined_at IS NOT NULL AND o.target_professional_id = p.user_id)
        AND NOT ${hasCurrentQuoteSql(Prisma.sql`p.user_id`)}
      ORDER BY score DESC
      ${limit ? Prisma.sql`LIMIT ${limit}` : Prisma.empty}
    `;
  }

  /**
   * Runs when an open order is created or comes back. Answers who was released: pass them to `announce` once the
   * transaction commits.
   */
  async releaseFirstWave(orderId: string, tx: Tx): Promise<string[]> {
    const top = await this.candidates(orderId, tx, BusinessRules.FIRST_WAVE_SIZE);
    return this.release(orderId, 1, top, tx);
  }

  /** Runs from the scheduler 2 h after creation if the order still has fewer than 5 quotes. */
  async releaseSecondWave(orderId: string, tx: Tx): Promise<string[]> {
    const everyone = await this.candidates(orderId, tx);
    const released = await this.release(orderId, 2, everyone, tx);
    await tx.order.update({ where: { id: orderId }, data: { currentWave: 2 } });
    return released;
  }

  /**
   * The client refused every quote of a full order: it goes at once to every eligible professional without a quote on it.
   * Who saw it earlier in this round is told again, since it had no place left for them.
   */
  async releaseToOthers(orderId: string, tx: Tx): Promise<string[]> {
    const { waveStartedAt } = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { waveStartedAt: true } });
    await tx.orderVisibility.updateMany({
      where: { orderId, releasedAt: { gte: waveStartedAt }, professional: { quotes: { none: { orderId } } } },
      data: { releasedAt: new Date(waveStartedAt.getTime() - 1) },
    });
    return this.releaseSecondWave(orderId, tx);
  }

  /** Refreshes the lists of the professionals an order was released to. Only after the commit: before it they would not find the order. */
  announce(orderId: string, professionalIds: string[]): void {
    this.realtime.emitToUsers(professionalIds, 'order.available', { orderId });
  }

  private async release(orderId: string, wave: number, candidates: Candidate[], tx: Tx): Promise<string[]> {
    if (candidates.length === 0) return [];
    const releasedAt = new Date();
    // Who saw it in an earlier round gets a new release: it goes to the top of their list and their answer counts from now.
    await tx.orderVisibility.deleteMany({ where: { orderId, professionalId: { in: candidates.map((c) => c.professional_id) } } });
    await tx.orderVisibility.createMany({
      data: candidates.map((c) => ({ orderId, professionalId: c.professional_id, wave, score: c.score, releasedAt })),
    });
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { category: true } });
    const ids = candidates.map((c) => c.professional_id);
    await this.notifications.enqueueNewOrder(
      ids,
      {
        type: 'order.available',
        title: `Novo pedido de ${order.category.name.toLowerCase()}`,
        body: 'Um cliente perto de você está pedindo orçamento',
        data: { orderId },
      },
      tx,
    );
    return ids;
  }

  /**
   * Recomputes the numbers behind the score. Runs every 15 minutes for everyone, and at once for a professional who
   * gets a review (inside its transaction), so the new rating shows together with it.
   */
  async refreshMetrics(only?: { professionalId: string; tx: Tx }): Promise<void> {
    await (only?.tx ?? this.prisma).$executeRaw`
      INSERT INTO professional_metrics (professional_id, adjusted_rating, rating_count, avg_response_minutes,
                                        bookings_this_month, opportunity_share, updated_at)
      SELECT p.user_id,
             -- Bayesian average: new professionals start near 4.0 instead of 0 or 5
             (COALESCE(SUM(r.stars), 0)::float + ${START.stars * START.reviews}::float) / (COUNT(r.author_id) + ${START.reviews}::int),
             COUNT(r.author_id),
             resp.avg_minutes,
             COALESCE(b.month_count, 0),
             COALESCE(b.month_count::float / NULLIF(totals.total, 0), 0),
             now()
      FROM professional_profiles p
      -- Only reviews of the professional's work, once revealed (blind until both sides reviewed). Each person counts
      -- once, with the average of the stars they gave, so nobody climbs on many services with the same friend.
      LEFT JOIN (
        SELECT target_id, author_id, AVG(stars) AS stars FROM reviews
        WHERE about = 'PROFESSIONAL' AND ${visibleReviewSql(Prisma.sql`reveal_at`)}
        GROUP BY target_id, author_id
      ) r ON r.target_id = p.user_id
      LEFT JOIN LATERAL (
        -- Response time: a quote and a refused direct order both count as an answer, from when the order
        -- reached the professional. A direct order left without an answer counts as the slowest answer, unless they
        -- had answered and only the new time was missing.
        -- None of this touches the stars.
        SELECT AVG(answers.minutes) AS avg_minutes FROM (
          SELECT EXTRACT(EPOCH FROM (q.created_at - v.released_at)) / 60.0 AS minutes
          FROM quotes q
          JOIN order_visibility v ON v.order_id = q.order_id AND v.professional_id = q.professional_id
          WHERE q.professional_id = p.user_id AND q.created_at > now() - interval '90 days'
            -- A quote from before the order came back and was released to them again.
            AND q.created_at >= v.released_at
          UNION ALL
          SELECT EXTRACT(EPOCH FROM (o.declined_at - v.released_at)) / 60.0
          FROM orders o
          JOIN order_visibility v ON v.order_id = o.id AND v.professional_id = o.target_professional_id
          WHERE o.target_professional_id = p.user_id AND o.declined_at > now() - interval '90 days'
          UNION ALL
          SELECT ${BusinessRules.MISSED_DIRECT_DEADLINE_MINUTES}::numeric
          FROM orders o
          WHERE o.target_professional_id = p.user_id AND o.deadline_missed_at > now() - interval '90 days'
            AND NOT EXISTS (
              SELECT 1 FROM quotes q WHERE q.order_id = o.id AND q.professional_id = p.user_id AND q.created_at < o.deadline_missed_at
            )
        ) answers
      ) resp ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*) AS month_count FROM bookings bk
        WHERE bk.professional_id = p.user_id AND bk.created_at >= date_trunc('month', now())
      ) b ON true
      CROSS JOIN LATERAL (
        SELECT COUNT(*) AS total FROM bookings WHERE created_at >= date_trunc('month', now())
      ) totals
      ${only ? Prisma.sql`WHERE p.user_id = ${only.professionalId}::uuid` : Prisma.empty}
      GROUP BY p.user_id, resp.avg_minutes, b.month_count, totals.total
      ON CONFLICT (professional_id) DO UPDATE SET
        adjusted_rating = EXCLUDED.adjusted_rating,
        rating_count = EXCLUDED.rating_count,
        avg_response_minutes = EXCLUDED.avg_response_minutes,
        bookings_this_month = EXCLUDED.bookings_this_month,
        opportunity_share = EXCLUDED.opportunity_share,
        updated_at = now()
    `;
    if (!only) this.logger.debug('Professional metrics refreshed');
  }
}
