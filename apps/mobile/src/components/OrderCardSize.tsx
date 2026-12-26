import type { ReactNode } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { spacing } from '@/theme';
import { TextGrowth } from './AppText';

const android = Platform.OS === 'android';

/** Many Android phones are set one step above the normal letter size, which iPhones rarely are. */
const ANDROID_FIRST_STEP = 1.15;

/** Space and icon of the cards of orders: a little tighter on Android, whose screens are wider. */
export const orderCard = android ? { padding: 14, gap: 10, icon: 50 } : { padding: spacing.lg, gap: spacing.md, icon: 54 };

/**
 * Keeps the cards of orders on Android the size they have on an iPhone. The first step of bigger letters is not
 * followed inside it; from there on the letters grow as the person asked for.
 */
export function OrderCardSize({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  return <TextGrowth value={android ? Math.max(1, fontScale / ANDROID_FIRST_STEP) : undefined}>{children}</TextGrowth>;
}
