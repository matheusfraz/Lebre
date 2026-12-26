import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadowOffset, spacing } from '@/theme';
import { FittedText } from './FittedText';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'accept' | 'destructive';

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

const palette: Record<Variant, { bg: string; fg: string; outlined: boolean; shadow: boolean }> = {
  primary: { bg: colors.yellow, fg: colors.ink, outlined: true, shadow: true },
  secondary: { bg: colors.purple, fg: colors.white, outlined: true, shadow: true },
  outline: { bg: colors.white, fg: colors.ink, outlined: true, shadow: true },
  ghost: { bg: 'transparent', fg: colors.purple, outlined: false, shadow: false },
  danger: { bg: 'transparent', fg: colors.danger, outlined: false, shadow: false },
  /** "Aceitar", beside a `destructive` "Recusar". */
  accept: { bg: colors.accept, fg: colors.white, outlined: true, shadow: true },
  /** A no, or the final step of something that cannot be undone, such as deleting the account. */
  destructive: { bg: colors.danger, fg: colors.white, outlined: true, shadow: true },
};

/** Chunky sticker button. It sinks into its shadow when pressed. */
export function Button({ label, onPress, variant = 'primary', icon: Icon, loading, disabled, compact, flat, style }: ButtonProps) {
  const p = flat ? { ...palette[variant], shadow: false } : palette[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={onPress}
      disabled={inactive}
      style={[
        { paddingRight: p.shadow ? shadowOffset : 0, paddingBottom: p.shadow ? shadowOffset : 0, opacity: disabled ? 0.5 : 1 },
        style,
      ]}
    >
      {({ pressed }) => (
        <View>
          {p.shadow && <View style={[StyleSheet.absoluteFill, styles.shadow]} />}
          <View
            style={[
              styles.body,
              compact && styles.compact,
              {
                backgroundColor: p.bg,
                borderWidth: p.outlined ? 2.5 : 0,
                opacity: pressed && !p.shadow ? 0.8 : 1,
                transform: pressed && p.shadow ? [{ translateX: shadowOffset - 1 }, { translateY: shadowOffset - 1 }] : [],
              },
            ]}
          >
            {loading ? (
              <ActivityIndicator color={p.fg} />
            ) : (
              <>
                <FittedText
                  variant={compact ? 'label' : 'h3'}
                  color={p.fg}
                  numberOfLines={2}
                  style={{ fontWeight: '900', textAlign: 'center' }}
                >
                  {label}
                </FittedText>
                {Icon && <Icon size={compact ? 16 : 22} color={p.fg} strokeWidth={2.75} />}
              </>
            )}
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shadow: { top: shadowOffset, left: shadowOffset, backgroundColor: colors.ink, borderRadius: radius.lg },
  body: {
    minHeight: 60,
    borderRadius: radius.lg,
    borderColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  compact: { minHeight: 46, paddingHorizontal: spacing.lg, borderRadius: radius.md },
});
