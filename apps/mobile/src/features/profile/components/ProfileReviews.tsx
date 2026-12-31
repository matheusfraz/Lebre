import type { ReviewItem } from '@lebre/shared';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, ListCard, SectionHeader } from '@/components';
import { ReviewRow, Stars } from '@/features/professionals/components/ReviewRow';
import { colors, spacing } from '@/theme';

/** Reviews on the page before "Ver todas". */
const REVIEWS_SHOWN = 2;

interface ProfileReviewsProps {
  reviews: ReviewItem[];
  /** How many people rated. More than the reviews when the API sent only the latest ones. */
  count: number;
  /** In place of the reviews while there are none. */
  empty: string;
  /** Last line of the card. */
  children?: ReactNode;
}

/** The reviews of a profile in one card. The average is on the first card (`ProfileCard`): each person once, the latest ones, and the others on "Ver todas". */
export function ProfileReviews({ reviews, count, empty, children }: ProfileReviewsProps) {
  const [open, setOpen] = useState(false);
  const more = count > reviews.length ? 'Ver mais' : 'Ver todas';
  return (
    <>
      <SectionHeader
        title="Avaliações"
        action={reviews.length > REVIEWS_SHOWN ? (open ? 'Ver menos' : more) : undefined}
        onAction={() => setOpen(!open)}
      />
      <ListCard>
        {reviews.length ? (
          (open ? reviews : reviews.slice(0, REVIEWS_SHOWN)).map((r, i) => <ReviewRow key={i} review={r} />)
        ) : (
          <View style={{ alignItems: 'center', gap: spacing.sm, padding: spacing.xl }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Stars value={0} size={26} empty={colors.purpleLight} />
            </View>
            <AppText color={colors.muted} center>
              {empty}
            </AppText>
          </View>
        )}
        {children}
      </ListCard>
    </>
  );
}
