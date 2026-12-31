import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { border, colors, radius, shadowOffset, spacing } from '@/theme';
import { FittedText } from './FittedText';
import { nativeDriver } from './motion';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'dangerOutline' | 'destructive';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  /** Without the shadow, for a button inside a card that already has one. */
  flat?: boolean;
  style?: StyleProp<ViewStyle>;
}

const palette: Record<Variant, { bg: string; fg: string; edge?: string }> = {
  primary: { bg: colors.yellow, fg: colors.ink, edge: colors.ink },
  secondary: { bg: colors.purple, fg: colors.white },
  outline: { bg: colors.white, fg: colors.ink, edge: colors.ink },
  ghost: { bg: 'transparent', fg: colors.purple },
  danger: { bg: 'transparent', fg: colors.danger },
  dangerOutline: { bg: colors.white, fg: colors.danger, edge: colors.danger },
  /** The final step of something that cannot be undone, such as deleting the account. */
  destructive: { bg: colors.danger, fg: colors.white },
};

/**
 * Button that gives way under the finger. The yellow one is the main action of a screen and the only one with the
 * outline and the solid shadow of the brand, into which it sinks when pressed. The others are plain.
 */
export function Button({ label, onPress, variant = 'primary', icon: Icon, loading, disabled, compact, flat, style }: ButtonProps) {
  // The yellow action and the red one wait in plain lilac until they can be used: faded, they looked dirty.
  const resting = (variant === 'primary' || variant === 'destructive') && !!disabled;
  const p = resting ? { bg: colors.resting, fg: colors.muted, edge: undefined } : palette[variant];
  const brand = variant === 'primary' && !flat && !resting;
  const rounded = compact ? radius.md : BUTTON_RADIUS;
  const inactive = disabled || loading;
  const [press] = useState(() => new Animated.Value(0));
  const move = (toValue: number) =>
    Animated.spring(press, { toValue, speed: toValue ? 60 : 24, bounciness: toValue ? 0 : 8, useNativeDriver: nativeDriver }).start();
  const sink = press.interpolate({ inputRange: [0, 1], outputRange: [0, shadowOffset - 1] });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={onPress}
      onPressIn={() => move(1)}
      onPressOut={() => move(0)}
      disabled={inactive}
      style={[variant === 'primary' && !flat && { paddingBottom: shadowOffset }, { opacity: disabled && !resting ? 0.45 : 1 }, style]}
    >
      {brand && <View style={[StyleSheet.absoluteFill, { top: shadowOffset, backgroundColor: colors.ink, borderRadius: rounded }]} />}
      <Animated.View
        style={[
          styles.body,
          compact && styles.compact,
          {
            borderRadius: rounded,
            backgroundColor: p.bg,
            borderWidth: brand ? border.width : p.edge ? 1.5 : 0,
            borderColor: p.edge,
            transform: brand ? [{ translateY: sink }] : [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }],
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={p.fg} />
        ) : (
          <>
            <FittedText variant={compact ? 'label' : 'h3'} color={p.fg} numberOfLines={2} style={{ textAlign: 'center' }}>
              {label}
            </FittedText>
            {Icon && <Icon size={compact ? 16 : 20} color={p.fg} strokeWidth={2.5} />}
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

const BUTTON_RADIUS = 18;

const styles = StyleSheet.create({
  body: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  compact: { minHeight: 46, paddingHorizontal: spacing.lg },
});
