import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import { colors } from '@/theme';

/** Lavender graph-paper background used behind the client screens. */
export function GridBackground({ cell = 44 }: { cell?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.lavender }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="grid" width={cell} height={cell} patternUnits="userSpaceOnUse">
            <Path d={`M ${cell} 0 L 0 0 0 ${cell}`} fill="none" stroke={colors.gridLine} strokeWidth={1.5} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#grid)" />
      </Svg>
    </View>
  );
}
