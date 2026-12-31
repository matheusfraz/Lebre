import type { Tabs } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Briefcase, ClipboardList, House, MessageCircle, User, type LucideIcon } from 'lucide-react-native';
import { Animated, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';
import { CountBadge } from './CountBadge';
import { FittedText } from './FittedText';
import { useAndroidKeyboardOpen } from './KeyboardFit';
import { useReducedMotion } from './motion';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Height of the bar, for the pages to leave room under their content. */
export const TAB_BAR_HEIGHT = 68;

const BAR_PADDING = 8;

const icons: Record<string, LucideIcon> = { home: House, orders: ClipboardList, work: Briefcase, chats: MessageCircle, profile: User };

/** Floating black pill with the main tabs ("Trabalho" only for subscribed professionals); the active one gets a yellow bubble and its label. */
export function TabBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  // The narrowest phones (iPhone SE) need every point to fit "Conversas" and the other four.
  const narrow = useWindowDimensions().width < 350;
  // On phones that shrink the window the bar would ride up on the keyboard, over what is being typed.
  const typing = useAndroidKeyboardOpen();
  // The yellow bubble slides from one tab to the other, taking the size of the one it goes to.
  const reduced = useReducedMotion();
  const [widths, setWidths] = useState<Record<string, number>>({});
  const gap = narrow ? 0 : 4;
  const shownRoutes = state.routes.filter((r) => (descriptors[r.key].options as { href?: string | null }).href !== null);
  const active = shownRoutes.findIndex((r) => r.key === state.routes[state.index].key);
  // Added up from the widths: a tab that only moves aside does not always report its new place.
  const left = shownRoutes.slice(0, Math.max(0, active)).reduce((sum, r) => sum + (widths[r.key] ?? 0) + gap, BAR_PADDING);
  const width = widths[state.routes[state.index].key];
  const [x] = useState(() => new Animated.Value(0));
  const [size] = useState(() => new Animated.Value(0));
  const shown = useRef(false);
  useEffect(() => {
    if (!width) return;
    // The first time it is just there.
    if (reduced || !shown.current) {
      x.setValue(left);
      size.setValue(width);
      shown.current = true;
      return;
    }
    const spring = { speed: 18, bounciness: 6, useNativeDriver: false };
    const move = Animated.parallel([
      Animated.spring(x, { toValue: left, ...spring }),
      Animated.spring(size, { toValue: width, ...spring }),
    ]);
    move.start();
    return () => move.stop();
  }, [left, width, reduced, x, size]);
  if (typing) return null;
  // Five tabs need tighter bubbles to fit a small phone.
  const compact = shownRoutes.length > 4;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, spacing.md), alignItems: 'center' }}
    >
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.ink,
          borderRadius: 999,
          height: TAB_BAR_HEIGHT,
          padding: BAR_PADDING,
          gap,
          boxShadow: '0px 10px 24px rgba(24, 14, 66, 0.28)',
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: BAR_PADDING,
            left: x,
            width: size,
            height: 52,
            borderRadius: 999,
            backgroundColor: colors.yellow,
          }}
        />
        {state.routes.map((route, index) => {
          // A tab hidden with `href: null` (like "Trabalho" for non-professionals) stays out of the bar.
          if ((descriptors[route.key].options as { href?: string | null }).href === null) return null;
          const focused = state.index === index;
          const Icon = icons[route.name] ?? House;
          const label = descriptors[route.key].options.title ?? route.name;
          const badge = descriptors[route.key].options.tabBarBadge;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={badge ? `${label}, ${badge} esperando você` : label}
              onPress={() => {
                if (!focused) navigateToTab(route.key);
              }}
              onLayout={(e) => {
                const { width: w } = e.nativeEvent.layout;
                setWidths((all) => (all[route.key] === w ? all : { ...all, [route.key]: w }));
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                height: 52,
                minWidth: narrow ? 38 : compact ? 46 : 52,
                paddingHorizontal: narrow ? (focused ? 10 : 8) : focused ? (compact ? 14 : 18) : compact ? 10 : 14,
                borderRadius: 999,
                justifyContent: 'center',
              }}
            >
              <View>
                <Icon size={22} color={focused ? colors.ink : colors.white} strokeWidth={2.5} />
                {!!badge && !focused && <CountBadge count={badge} />}
              </View>
              {focused && (
                <FittedText variant="label" style={{ fontWeight: '800', fontSize: 15 }}>
                  {label}
                </FittedText>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
