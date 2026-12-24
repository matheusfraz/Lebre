import { Text, type TextProps } from 'react-native';
import { colors, text } from '@/theme';

type Variant = keyof typeof text;

interface AppTextProps extends TextProps {
  variant?: Variant;
  color?: string;
  /** Centered, over the full width of its column: a box as wide as the text could lose the last word on Android (see `FittedText`). */
  center?: boolean;
}

export function AppText({ variant = 'body', color = colors.text, center, style, ...rest }: AppTextProps) {
  return <Text {...rest} style={[text[variant], { color }, center && { textAlign: 'center', alignSelf: 'stretch' }, style]} />;
}
