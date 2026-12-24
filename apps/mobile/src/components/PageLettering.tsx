import { useWindowDimensions, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { colors, shadowOffset } from '@/theme';
import { LETTERING, type LetteredPage } from './pageLetteringPaths';

/** Outline around the letters, as thick as the one of the hares. */
const OUTLINE = 3.5;
/** Size of the letters on a 390 pt wide phone. */
const FONT_SIZE = 45;

/**
 * The name of a main tab drawn like its hare: white, with the black outline and solid shadow of the stickers, going
 * up toward the hare. A drawing and not text, so it is the same on every phone; screen readers get `label`.
 */
export function PageLettering({ page, label }: { page: LetteredPage; label: string }) {
  const { width: screen } = useWindowDimensions();
  const word = LETTERING[page];
  const scale = (FONT_SIZE / 100) * Math.min(1, screen / 390);
  const width = word.width * scale + OUTLINE * 2 + shadowOffset;
  const height = word.height * scale + OUTLINE * 2 + shadowOffset;
  // The shadow is the outline repeated down to the corner, one point at a time.
  const steps = Array.from({ length: shadowOffset + 1 }, (_, i) => i);
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={label} style={{ width, height, marginLeft: -OUTLINE }}>
      <Svg width={width} height={height}>
        {steps.map((step) => (
          <G key={step} transform={`translate(${OUTLINE + step} ${OUTLINE + step}) scale(${scale})`}>
            <Path d={word.d} fill={colors.ink} stroke={colors.ink} strokeWidth={(OUTLINE * 2) / scale} strokeLinejoin="round" />
          </G>
        ))}
        <G transform={`translate(${OUTLINE} ${OUTLINE}) scale(${scale})`}>
          <Path d={word.d} fill={colors.white} />
        </G>
      </Svg>
    </View>
  );
}
