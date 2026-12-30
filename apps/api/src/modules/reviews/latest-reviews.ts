import type { PrismaService } from '../../database/prisma.service';
import type { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { Prisma } from '../../generated/prisma/client.js';
import { notBlockedBySql } from '../safety/blocks';
import { reviewAuthor, reviewAuthorSelect, sideSql, type ReviewSide } from './ratings';
import { visibleReviewSql } from './review-window';

interface LatestReviewsQuery {
  /** Who the reviews are about. */
  targetId: string;
  /** Only their work, or only them as a client. Both without it. */
  about?: ReviewSide;
  /** Leaves out the people this user blocked. */
  viewerId?: string;
  skip?: number;
  take: number;
}

/**
 * The reviews of a profile, newest first: each person shows once, with their latest review and how many services the
 * two completed together (`services`). Who rated the same user as a professional and as a client shows once on each side.
 */
export async function latestReviews(
  prisma: Pick<PrismaService, '$queryRaw' | 'review'>,
  storage: SupabaseStorageService,
  { targetId, about, viewerId, skip = 0, take }: LatestReviewsQuery,
) {
  const rows = await prisma.$queryRaw<{ id: string; services: number }[]>`
    SELECT latest.id, (
      SELECT COUNT(*)::int FROM bookings b
      WHERE b.status = 'COMPLETED'
        AND b.professional_id = CASE WHEN latest.about = 'PROFESSIONAL' THEN latest.target_id ELSE latest.author_id END
        AND b.client_id = CASE WHEN latest.about = 'PROFESSIONAL' THEN latest.author_id ELSE latest.target_id END
    ) AS services
    FROM (
      SELECT DISTINCT ON (r.author_id, r.about) r.id, r.author_id, r.target_id, r.about, r.created_at
      FROM reviews r
      WHERE r.target_id = ${targetId}::uuid AND ${visibleReviewSql(Prisma.sql`r.reveal_at`)}
        ${about ? Prisma.sql`AND r.about = ${sideSql(about)}` : Prisma.empty}
        ${viewerId ? Prisma.sql`AND ${notBlockedBySql(viewerId, Prisma.sql`r.author_id`)}` : Prisma.empty}
      ORDER BY r.author_id, r.about, r.created_at DESC, r.id
    ) latest
    ORDER BY latest.created_at DESC, latest.id
    LIMIT ${take} OFFSET ${skip}
  `;
  const reviews = await prisma.review.findMany({
    where: { id: { in: rows.map((r) => r.id) } },
    select: { id: true, stars: true, comment: true, about: true, createdAt: true, author: { select: reviewAuthorSelect } },
  });
  const byId = new Map(reviews.map((r) => [r.id, r]));
  return rows.flatMap(({ id, services }) => {
    const review = byId.get(id);
    if (!review) return [];
    const { stars, comment, about, createdAt, author } = review;
    return [{ stars, comment, about, createdAt, author: reviewAuthor(storage, author), services }];
  });
}
