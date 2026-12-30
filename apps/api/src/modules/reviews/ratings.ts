import { BusinessRules } from '../../config/business-rules';
import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../database/prisma.service';
import type { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { visibleReviewSql } from './review-window';

export type ReviewSide = 'PROFESSIONAL' | 'CLIENT';

/**
 * SQL query with the rating of a user (a column or a parameter), from the reviews everyone sees: `avg` and `count`.
 * Each person counts once, with the average of the stars they gave: ten reviews by a friend weigh the same as one by
 * a client. `count` is how many people rated. The ranking does the same for everyone at once (`refreshMetrics`).
 */
export const ratingSql = (about: ReviewSide, userId: Prisma.Sql) => Prisma.sql`
  SELECT AVG(person.stars)::float AS avg, COUNT(*)::int AS count
  FROM (
    SELECT AVG(r.stars) AS stars FROM reviews r
    WHERE r.target_id = ${userId} AND r.about = ${sideSql(about)} AND ${visibleReviewSql(Prisma.sql`r.reveal_at`)}
    GROUP BY r.author_id
  ) person`;

/** As a literal, so Postgres reads it as the enum of the column. */
export const sideSql = (about: ReviewSide) => (about === 'CLIENT' ? Prisma.sql`'CLIENT'` : Prisma.sql`'PROFESSIONAL'`);

export async function ratingOf(prisma: Pick<PrismaService, '$queryRaw'>, about: ReviewSide, userId: string) {
  const [rating] = await prisma.$queryRaw<{ avg: number | null; count: number }[]>`${ratingSql(about, Prisma.sql`${userId}::uuid`)}`;
  return rating;
}

/**
 * Client average shown to professionals, from the stars professionals gave them (`ratingSql`). Until enough different
 * professionals rated them the average is null and the app shows "Novo no Lebre", so one bad rating does not mark anyone.
 */
export function clientRating(stars: { avg: number | null; count: number }) {
  return { average: stars.count >= BusinessRules.CLIENT_RATING_MIN_REVIEWS ? stars.avg : null, count: stars.count };
}

/**
 * The author of a review as lists show it. Tapping them opens their profile: the professional profile
 * when they work on Lebre (`isProfessional`), otherwise the client profile (`GET /users/:id/profile`).
 */
export const reviewAuthorSelect = {
  id: true,
  name: true,
  photoPath: true,
  deletedAt: true,
  professional: { select: { status: true } },
} as const;

export function reviewAuthor(
  storage: SupabaseStorageService,
  author: { id: string; name: string | null; photoPath: string | null; deletedAt: Date | null; professional: { status: string } | null },
) {
  return {
    id: author.id,
    name: author.name,
    photoUrl: author.photoPath ? storage.publicUrl(author.photoPath) : null,
    isProfessional: isActiveProfessional(author.professional),
    /** The author deleted the account: the review stays, shown as "Conta excluída", and opens no profile. */
    deletedAt: author.deletedAt,
  };
}

/** Has a professional profile that was not suspended (a deleted account suspends it). */
export const isActiveProfessional = (profile: { status: string } | null) => !!profile && profile.status !== 'SUSPENDED';

/** A user's rating as a client, from the visible stars professionals gave them. */
export async function clientRatingOf(prisma: Pick<PrismaService, '$queryRaw'>, userId: string) {
  return clientRating(await ratingOf(prisma, 'CLIENT', userId));
}
