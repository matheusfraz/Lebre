import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import { colors } from '@/theme';

interface GridBackgroundProps {
  cell?: number;
  color?: string;
  line?: string;
  /** Only the lines going down: behind the status bar, where the page scrolls under it. */
  columnsOnly?: boolean;
}

/** Graph-paper background: lavender behind the inner screens, in the color of the page at the top of the main tabs. */
export function GridBackground({ cell = 44, color = colors.lavender, line = colors.gridLine, columnsOnly }: GridBackgroundProps) {
  // One pattern per color: on the web, equal ids would all draw the first one.
  const id = `grid-${line.replace('#', '')}${columnsOnly ? '-columns' : ''}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} x={cell / 2} y={cell / 2} width={cell} height={cell} patternUnits="userSpaceOnUse">
            <Path d={columnsOnly ? `M 0 0 V ${cell}` : `M ${cell} 0 L 0 0 0 ${cell}`} fill="none" stroke={line} strokeWidth={1.5} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
