import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { border, colors, radius, shadowOffset, spacing } from '@/theme';

interface StickerProps {
  children: ReactNode;
  color?: string;
  /** A line of another color across the top, such as where an order stands. */
  top?: { color: string; content: ReactNode };
  shadow?: boolean;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * The Lebre "sticker" surface: thick black outline with a solid black shadow
 * offset to the bottom right. Base of cards, buttons and tiles.
 */
export function Sticker({ children, color = colors.white, top, shadow = true, rounded = radius.lg, style, contentStyle }: StickerProps) {
  return (
    <View style={[{ paddingRight: shadow ? shadowOffset : 0, paddingBottom: shadow ? shadowOffset : 0 }, style]}>
      {shadow && (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { top: shadowOffset, left: shadowOffset, backgroundColor: colors.ink, borderRadius: rounded }]}
        />
      )}
      {top ? (
        // The outline is a black shape behind the two colors, not a border: next to a border, the phone leaves a thin
        // line of the white of the card around the top.
        <View style={{ backgroundColor: border.color, borderRadius: rounded, padding: border.width }}>
          <View style={{ borderRadius: rounded - border.width, overflow: 'hidden' }}>
            <View style={[styles.top, { backgroundColor: top.color }]}>{top.content}</View>
            <View style={[{ backgroundColor: color }, contentStyle]}>{children}</View>
          </View>
        </View>
      ) : (
        <View
          style={[
            { backgroundColor: color, borderRadius: rounded, borderWidth: border.width, borderColor: border.color, overflow: 'hidden' },
            contentStyle,
          ]}
        >
          {children}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: border.width,
    borderColor: border.color,
  },
});
