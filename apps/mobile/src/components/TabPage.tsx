import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HERO_RADIUS, pageStyles, spacing, text, type PageName } from '@/theme';
import { AppText } from './AppText';
import { GridBackground } from './GridBackground';
import { HareSpeech } from './HareSpeech';
import { PageHare, useHareHeight } from './PageHare';
import { Screen } from './Screen';
import { TAB_BAR_HEIGHT } from './TabBar';
import type { Refresh } from './usePulledRefresh';

/** Space on the sides of the main tabs. A list that scrolls sideways takes it back with a negative margin. */
export const PAGE_MARGIN = 20;

interface TabPageProps {
  page: PageName;
  title?: string;
  /** What the hare says about the page: what is new on it, or that all is well. */
  speech?: string;
  /** Before the title, e.g. the back button of a page that is not a tab. */
  start?: ReactNode;
  /** At the end of the title line, on a page without a hare. */
  action?: ReactNode;
  /** Above the title. */
  top?: ReactNode;
  /** Under the title, such as the status of the professional or the count of orders. */
  below?: ReactNode;
  /** How much of the first card goes over the colored top. */
  overlap?: number;
  hare?: boolean;
  /** Room at the end for the tab bar. Off on a page that opens over the tabs. */
  tabBar?: boolean;
  /** Pinned to the bottom, on a page without the tab bar. */
  footer?: ReactNode;
  /** The first child is the card that goes over the edge of the colored top. */
  children: ReactNode;
  onRefresh?: Refresh;
}

/**
 * A main tab: the top in the color of the page, with its hare peeking from behind the first card, over the
 * same graph paper as the other screens. Colors in `theme/pages.ts`, hares in `PageHare`.
 */
export function TabPage({
  page,
  title,
  speech,
  start,
  action,
  top,
  below,
  overlap = 30,
  hare = true,
  tabBar = true,
  children,
  ...screen
}: TabPageProps) {
  const look = pageStyles[page];
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const hareHeight = useHareHeight(page);
  // Small phones get smaller titles, so they stay clear of the hare.
  const scale = Math.min(1, width / 390);

  const hero = (
    <View>
      {/* Pulling the page down on an iPhone shows what is above it: the same color. */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: -600, height: 600, backgroundColor: look.color }} />
      <View
        style={{
          overflow: 'hidden',
          minHeight: hare ? hareHeight + overlap : undefined,
          paddingHorizontal: PAGE_MARGIN,
          paddingTop: spacing.md,
          paddingBottom: overlap + spacing.lg,
          borderBottomLeftRadius: HERO_RADIUS,
          borderBottomRightRadius: HERO_RADIUS,
        }}
      >
        <GridBackground color={look.color} line={look.gridLine} />
        {hare && <PageHare page={page} overlap={overlap} />}
        {top}
        {title && (
          <View style={{ marginTop: top ? spacing.xl : spacing.xs, gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
              {start}
              <AppText
                variant="h1"
                color={look.onColor}
                accessibilityRole="header"
                maxFontSizeMultiplier={1.15}
                style={{ flex: 1, fontSize: text.h1.fontSize * scale, lineHeight: text.h1.lineHeight * scale }}
              >
                {title}
              </AppText>
              {action}
            </View>
            {speech && <HareSpeech>{speech}</HareSpeech>}
            {below}
          </View>
        )}
      </View>
    </View>
  );

  return (
    <Screen
      {...screen}
      focused={focused}
      hero={hero}
      topColor={look.color}
      refreshColor={look.onColor}
      contentStyle={{
        marginTop: -overlap,
        paddingTop: 0,
        paddingHorizontal: PAGE_MARGIN,
        paddingBottom: screen.footer ? spacing.lg : Math.max(insets.bottom, spacing.md) + (tabBar ? TAB_BAR_HEIGHT : 0) + spacing.xl,
      }}
    >
      {focused && <StatusBar style={look.statusBar} />}
      {children}
    </Screen>
  );
}
