import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { border, colors, radius, shadowOffset } from '@/theme';

interface StickerProps {
  children: ReactNode;
  color?: string;
  shadow?: boolean;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * The Lebre "sticker" surface: thick black outline with a solid black shadow
 * offset to the bottom right. Base of cards, buttons and tiles.
 */
export function Sticker({ children, color = colors.white, shadow = true, rounded = radius.lg, style, contentStyle }: StickerProps) {
  return (
    <View style={[{ paddingRight: shadow ? shadowOffset : 0, paddingBottom: shadow ? shadowOffset : 0 }, style]}>
      {shadow && (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { top: shadowOffset, left: shadowOffset, backgroundColor: colors.ink, borderRadius: rounded }]}
        />
      )}
      <View
        style={[
          { backgroundColor: color, borderRadius: rounded, borderWidth: border.width, borderColor: border.color, overflow: 'hidden' },
          contentStyle,
        ]}
      >
        {children}
      </View>
    </View>
  );
}
