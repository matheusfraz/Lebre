import { createContext, useContext } from 'react';
import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';
import { colors, fontFamily, text } from '@/theme';

type Variant = keyof typeof text;

/** How much the letters may grow with the size set on the phone, for the texts inside (see `OrderCardSize`). Without a value, all of it. */
export const TextGrowth = createContext<number | undefined>(undefined);

interface AppTextProps extends TextProps {
  variant?: Variant;
  color?: string;
  /** Centered, over the full width of its column: a box as wide as the text could lose the last word on Android (see `FittedText`). */
  center?: boolean;
}

/** Each weight of the title typeface is its own file: a `fontWeight` over it would make the phone thicken the letters by itself. */
function titleFont(weight: TextStyle['fontWeight']): TextStyle | undefined {
  if (weight === undefined) return undefined;
  return { fontFamily: Number(weight) >= 800 ? fontFamily.black : fontFamily.bold, fontWeight: 'normal' };
}

export function AppText({ variant = 'body', color = colors.text, center, style, ...rest }: AppTextProps) {
  const base: TextStyle = text[variant];
  const growth = useContext(TextGrowth);
  return (
    <Text
      maxFontSizeMultiplier={growth}
      {...rest}
      style={[
        base,
        { color },
        center && { textAlign: 'center', alignSelf: 'stretch' },
        style,
        base.fontFamily !== undefined && titleFont(StyleSheet.flatten(style)?.fontWeight),
      ]}
    />
  );
}
