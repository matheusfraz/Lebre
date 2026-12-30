import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';
import { colors, fontFamily, text } from '@/theme';
import { useAndroidLetterSize } from './letterSize';

type Variant = keyof typeof text;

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

/** The measures of a text that follow the size of the letters. */
function resized({ fontSize, lineHeight, letterSpacing }: TextStyle, by: number): TextStyle {
  return {
    ...(fontSize !== undefined && { fontSize: fontSize * by }),
    ...(lineHeight !== undefined && { lineHeight: lineHeight * by }),
    ...(letterSpacing !== undefined && { letterSpacing: letterSpacing * by }),
  };
}

export function AppText({ variant = 'body', color = colors.text, center, style, maxFontSizeMultiplier, ...rest }: AppTextProps) {
  const base: TextStyle = text[variant];
  const letters = useAndroidLetterSize();
  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      allowFontScaling={letters === undefined}
      style={[
        base,
        { color },
        center && { textAlign: 'center', alignSelf: 'stretch' },
        style,
        base.fontFamily !== undefined && titleFont(StyleSheet.flatten(style)?.fontWeight),
        letters !== undefined && resized({ ...base, ...StyleSheet.flatten(style) }, Math.min(letters, maxFontSizeMultiplier ?? letters)),
      ]}
    />
  );
}
