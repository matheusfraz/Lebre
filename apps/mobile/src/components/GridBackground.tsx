import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import { colors } from '@/theme';

interface GridBackgroundProps {
  cell?: number;
  color?: string;
  line?: string;
}

/** Graph-paper background: lavender behind the inner screens, in the color of the page at the top of the main tabs. */
export function GridBackground({ cell = 44, color = colors.lavender, line = colors.gridLine }: GridBackgroundProps) {
  // One pattern per color and size: on the web, equal ids would all draw the first one.
  const id = `grid-${line.replace('#', '')}-${cell}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} x={cell / 2} y={cell / 2} width={cell} height={cell} patternUnits="userSpaceOnUse">
            <Path d={`M ${cell} 0 L 0 0 0 ${cell}`} fill="none" stroke={line} strokeWidth={1.5} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
