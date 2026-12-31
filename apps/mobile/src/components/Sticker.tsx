import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { border, colors, lift, radius, shadowOffset, spacing } from '@/theme';

interface StickerProps {
  children: ReactNode;
  color?: string;
  /** A line of another color across the top, such as where an order stands. */
  top?: { color: string; content: ReactNode };
  /** Closes the card with content of its own colors, edge to edge, such as the categories of a professional. */
  bottom?: ReactNode;
  /** Lifts the card from the page: for the one that matters most and for what waits for an answer. */
  shadow?: boolean;
  /** The signature of the brand, a black outline over a solid shadow. Only for the main action of a screen and the first card of a profile. */
  outlined?: boolean;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/** The surface of Lebre: a white card with no outline, lifted by a soft shadow or lying flat. Base of cards and tiles. */
export function Sticker({
  children,
  color = colors.white,
  top,
  bottom,
  shadow = true,
  outlined,
  rounded = radius.lg,
  style,
  contentStyle,
}: StickerProps) {
  if (outlined) {
    return (
      <View style={[{ paddingRight: shadow ? shadowOffset : 0, paddingBottom: shadow ? shadowOffset : 0 }, style]}>
        {shadow && (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { top: shadowOffset, left: shadowOffset, backgroundColor: colors.ink, borderRadius: rounded }]}
          />
        )}
        {bottom ? (
          // The outline is a black shape behind, not a border: over colors that reach the edge, a border leaves a white thread on the iPhone.
          <View style={{ backgroundColor: border.color, borderRadius: rounded, padding: border.width }}>
            <View style={{ borderRadius: rounded - border.width, overflow: 'hidden' }}>
              <View style={[{ backgroundColor: color }, contentStyle]}>{children}</View>
              {bottom}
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
  return (
    // The shadow goes on a view of its own: the one inside cuts what goes over the round corners.
    <View style={[{ borderRadius: rounded, backgroundColor: color }, shadow && lift, style]}>
      {top || bottom ? (
        <View style={{ borderRadius: rounded, overflow: 'hidden' }}>
          {top && <View style={[styles.top, { backgroundColor: top.color }]}>{top.content}</View>}
          <View style={[{ backgroundColor: color }, contentStyle]}>{children}</View>
          {bottom}
        </View>
      ) : (
        <View style={[{ backgroundColor: color, borderRadius: rounded, overflow: 'hidden' }, contentStyle]}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 10, paddingHorizontal: spacing.lg },
});
