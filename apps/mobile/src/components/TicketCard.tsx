import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { border, categoryStyle, colors, radius, spacing } from '@/theme';
import { AppText } from './AppText';
import { Sticker } from './Sticker';

interface TicketCardProps {
  category: { name: string; slug: string };
  /** Small line under the category name, such as "Pedido direto" or "há 2 h". */
  subtitle?: string;
  /** Right side of the header: a price, a time left. */
  right?: ReactNode;
  onPress?: () => void;
  bodyColor?: string;
  bodyStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * The card of the order, quote and schedule lists: a header in the category's color with its icon,
 * so the kind of job reads at a glance, then the body. Pressed, it sinks into its shadow.
 */
export function TicketCard({ category, subtitle, right, onPress, bodyColor = colors.white, bodyStyle, children }: TicketCardProps) {
  const { icon: Icon, color } = categoryStyle(category.slug);
  const card = (pressed: boolean) => (
    <Sticker style={pressed ? { transform: [{ translateX: 3 }, { translateY: 3 }] } : undefined}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          backgroundColor: color,
          borderBottomWidth: border.width,
          borderColor: colors.ink,
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.sm,
            borderWidth: 2,
            borderColor: colors.ink,
            backgroundColor: colors.white,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={21} color={colors.ink} strokeWidth={2.5} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="h3" numberOfLines={1}>
            {category.name}
          </AppText>
          {subtitle && (
            <AppText variant="small" numberOfLines={1} style={{ fontWeight: '700' }}>
              {subtitle}
            </AppText>
          )}
        </View>
        {right}
      </View>
      <View style={[{ padding: spacing.lg, gap: spacing.md, backgroundColor: bodyColor }, bodyStyle]}>{children}</View>
    </Sticker>
  );
  if (!onPress) return card(false);
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      {({ pressed }) => card(pressed)}
    </Pressable>
  );
}
