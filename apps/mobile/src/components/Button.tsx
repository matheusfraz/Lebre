import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadowOffset, spacing } from '@/theme';
import { AppText } from './AppText';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'destructive';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

const palette: Record<Variant, { bg: string; fg: string; outlined: boolean; shadow: boolean }> = {
  primary: { bg: colors.yellow, fg: colors.ink, outlined: true, shadow: true },
  secondary: { bg: colors.purple, fg: colors.white, outlined: true, shadow: true },
  outline: { bg: colors.white, fg: colors.ink, outlined: true, shadow: true },
  ghost: { bg: 'transparent', fg: colors.purple, outlined: false, shadow: false },
  danger: { bg: 'transparent', fg: colors.danger, outlined: false, shadow: false },
  /** The final step of something that cannot be undone, such as deleting the account. */
  destructive: { bg: colors.danger, fg: colors.white, outlined: true, shadow: true },
};

/** Chunky sticker button. It sinks into its shadow when pressed. */
export function Button({ label, onPress, variant = 'primary', icon: Icon, loading, disabled, compact, style }: ButtonProps) {
  const p = palette[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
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
                transform: pressed && p.shadow ? [{ translateX: shadowOffset - 1 }, { translateY: shadowOffset - 1 }] : [],
              },
            ]}
          >
            {loading ? (
              <ActivityIndicator color={p.fg} />
            ) : (
              <>
                {/* Android with bold text and the default break strategy sometimes drops the last word ("Aceitar e"); simple measures it right. */}
                <AppText
                  variant={compact ? 'small' : 'h3'}
                  color={p.fg}
                  textBreakStrategy="simple"
                  numberOfLines={2}
                  style={{ fontWeight: '900', flexShrink: 1, textAlign: 'center' }}
                >
                  {label}
                </AppText>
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
  compact: { minHeight: 42, paddingHorizontal: spacing.lg, borderRadius: radius.md },
});
