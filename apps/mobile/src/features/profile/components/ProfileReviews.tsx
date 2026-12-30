import type { ReviewItem } from '@lebre/shared';
import { useState } from 'react';
import { AppText, ListCard, SectionHeader } from '@/components';
import { ReviewRow } from '@/features/professionals/components/ReviewRow';
import { colors } from '@/theme';

/** Reviews on the page before "Ver todas". */
const REVIEWS_SHOWN = 2;

interface ProfileReviewsProps {
  reviews: ReviewItem[];
  /** How many people rated. More than the reviews when the API sent only the latest ones. */
  count: number;
  /** In place of the reviews while there are none. */
  empty: string;
}

/** The reviews of a profile in one card. The average is on the photo (`ProfileCard`): each person once, the latest ones, and the others on "Ver todas". */
export function ProfileReviews({ reviews, count, empty }: ProfileReviewsProps) {
  const [open, setOpen] = useState(false);
  const more = count > reviews.length ? 'Ver mais' : 'Ver todas';
  return (
    <>
      <SectionHeader
        title={count > 0 ? `${count} ${count === 1 ? 'avaliação' : 'avaliações'}` : 'Avaliações'}
        action={reviews.length > REVIEWS_SHOWN ? (open ? 'Ver menos' : more) : undefined}
        onAction={() => setOpen(!open)}
      />
      {reviews.length ? (
        <ListCard>
          {(open ? reviews : reviews.slice(0, REVIEWS_SHOWN)).map((r, i) => (
            <ReviewRow key={i} review={r} />
          ))}
        </ListCard>
      ) : (
        <AppText color={colors.muted}>{empty}</AppText>
      )}
    </>
  );
}
