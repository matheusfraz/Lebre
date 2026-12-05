import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { ClipboardList, House, MessageCircle, User, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const icons: Record<string, LucideIcon> = { home: House, orders: ClipboardList, chats: MessageCircle, profile: User };

/** Floating black pill with the four main tabs; the active one gets a yellow bubble and its label. */
export function TabBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, spacing.md), alignItems: 'center' }}>
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.ink,
          borderRadius: 999,
          padding: 8,
          gap: 4,
          shadowColor: colors.ink,
          shadowOpacity: 0.25,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const Icon = icons[route.name] ?? House;
          const label = descriptors[route.key].options.title ?? route.name;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={() => {
                if (!focused) navigateToTab(route.key);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                height: 52,
                minWidth: 52,
                paddingHorizontal: focused ? 18 : 14,
                borderRadius: 999,
                justifyContent: 'center',
                backgroundColor: focused ? colors.yellow : 'transparent',
              }}
            >
              <Icon size={22} color={focused ? colors.ink : colors.white} strokeWidth={2.5} />
              {focused && (
                <AppText variant="small" style={{ fontWeight: '900' }}>
                  {label}
                </AppText>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
