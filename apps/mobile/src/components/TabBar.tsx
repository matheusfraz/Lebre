import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Briefcase, ClipboardList, House, MessageCircle, User, type LucideIcon } from 'lucide-react-native';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { FittedText } from './FittedText';
import { useAndroidKeyboardOpen } from './KeyboardFit';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Height of the bar, for the pages to leave room under their content. */
export const TAB_BAR_HEIGHT = 68;

const icons: Record<string, LucideIcon> = { home: House, orders: ClipboardList, work: Briefcase, chats: MessageCircle, profile: User };

/** Floating black pill with the main tabs ("Trabalho" only for subscribed professionals); the active one gets a yellow bubble and its label. */
export function TabBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  // The narrowest phones (iPhone SE) need every point to fit "Conversas" and the other four.
  const narrow = useWindowDimensions().width < 350;
  // On phones that shrink the window the bar would ride up on the keyboard, over what is being typed.
  const typing = useAndroidKeyboardOpen();
  if (typing) return null;
  // Five tabs need tighter bubbles to fit a small phone.
  const compact = state.routes.filter((r) => (descriptors[r.key].options as { href?: string | null }).href !== null).length > 4;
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
          padding: 8,
          gap: narrow ? 0 : 4,
          shadowColor: colors.ink,
          shadowOpacity: 0.25,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}
      >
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
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                height: 52,
                minWidth: narrow ? 38 : compact ? 46 : 52,
                paddingHorizontal: narrow ? (focused ? 10 : 8) : focused ? (compact ? 14 : 18) : compact ? 10 : 14,
                borderRadius: 999,
                justifyContent: 'center',
                backgroundColor: focused ? colors.yellow : 'transparent',
              }}
            >
              <View>
                <Icon size={22} color={focused ? colors.ink : colors.white} strokeWidth={2.5} />
                {!!badge && !focused && (
                  <View
                    style={{
                      position: 'absolute',
                      top: -8,
                      right: -10,
                      minWidth: 19,
                      height: 19,
                      paddingHorizontal: 4,
                      borderRadius: 10,
                      borderWidth: 2,
                      borderColor: colors.ink,
                      backgroundColor: colors.category.coral,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText style={{ fontSize: 10, lineHeight: 13, fontWeight: '900' }}>{badge}</AppText>
                  </View>
                )}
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
