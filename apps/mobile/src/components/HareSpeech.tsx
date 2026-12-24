import { useWindowDimensions, View } from 'react-native';
import { colors, radius } from '@/theme';
import { AppText } from './AppText';

const TAIL = 11;

/** What the hare of a page says about it, in a speech balloon pointing at the hare. Short: two lines at most. `dotColor`: the status it tells. */
export function HareSpeech({ children, dotColor }: { children: string; dotColor?: string }) {
  const { width } = useWindowDimensions();
  const small = width < 360;
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        gap: 8,
        // Up to where the hare begins. Always this wide: a box as wide as its text can lose the last word on Android (`FittedText`).
        width: Math.min(200, width * 0.5),
        paddingVertical: 10,
        paddingHorizontal: small ? 11 : 14,
        borderRadius: radius.md - 2,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: colors.white,
      }}
    >
      {/* A turned square whose inner half hides the outline of the balloon. */}
      <View
        style={{
          position: 'absolute',
          right: -TAIL / 2 - 2,
          top: '50%',
          marginTop: -TAIL / 2,
          width: TAIL,
          height: TAIL,
          borderTopWidth: 2,
          borderRightWidth: 2,
          borderColor: colors.ink,
          backgroundColor: colors.white,
          transform: [{ rotate: '45deg' }],
        }}
      />
      {dotColor && <View style={{ width: 10, height: 10, marginTop: 5, borderRadius: 5, backgroundColor: dotColor }} />}
      <AppText variant="label" maxFontSizeMultiplier={1.15} style={{ flex: 1, fontSize: small ? 13.5 : 15, lineHeight: small ? 18 : 20 }}>
        {children}
      </AppText>
    </View>
  );
}
