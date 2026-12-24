import { Platform, StyleSheet, View } from 'react-native';
import type { ComponentProps } from 'react';
import { text } from '@/theme';
import { AppText } from './AppText';

type FittedTextProps = Omit<ComponentProps<typeof AppText>, 'children'> & { children: string };

/** Extra width on Android: the phone fonts seen so far draw bold text about 5% wider than it was measured. */
const SLACK = 1.12;

/**
 * Text as wide as its content, for a label inside a button, a pill or a row.
 * Android phones with their own system font can draw bold text wider than React Native measured it: the last word
 * goes to a second line that has no room and disappears ("Avaliar o"). There, a hidden copy with bigger letters
 * makes the box a little wider than the text. Text that fills its column or has `flex: 1` already has that room.
 */
export function FittedText({ children, variant = 'body', style, ...rest }: FittedTextProps) {
  if (Platform.OS !== 'android') {
    return (
      <AppText {...rest} variant={variant} style={[{ flexShrink: 1 }, style]}>
        {children}
      </AppText>
    );
  }
  const fontSize = StyleSheet.flatten(style)?.fontSize ?? text[variant].fontSize;
  return (
    <View style={{ flexShrink: 1 }}>
      <View style={{ height: 0, overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <AppText variant={variant} numberOfLines={1} style={[style, { fontSize: fontSize * SLACK }]}>
          {children}
        </AppText>
      </View>
      <AppText textBreakStrategy="simple" {...rest} variant={variant} style={style}>
        {children}
      </AppText>
    </View>
  );
}
