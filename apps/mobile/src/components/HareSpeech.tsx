import { useWindowDimensions, View } from 'react-native';
import { colors, radius } from '@/theme';
import { AppText } from './AppText';

const TAIL = 11;

/** What the hare of a page says about it, in a speech balloon pointing at the hare. Short: two lines at most. */
export function HareSpeech({ children }: { children: string }) {
  const { width } = useWindowDimensions();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        // Up to where the hare begins.
        maxWidth: Math.min(200, width * 0.5),
        paddingVertical: 10,
        paddingHorizontal: 14,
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
      <AppText variant="label" maxFontSizeMultiplier={1.15} style={{ fontSize: 15, lineHeight: 20 }}>
        {children}
      </AppText>
    </View>
  );
}
