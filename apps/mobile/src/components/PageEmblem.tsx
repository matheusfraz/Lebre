import Svg, { Path } from 'react-native-svg';
import { pageStyles, type PageName } from '@/theme';

/** In a 200 x 200 box: a comic cloud for the chats. */
const SHAPES: Partial<Record<PageName, string>> = {
  chats:
    'M100.0 24.0 A28.1 28.1 0 0 1 148.9 41.8 A28.1 28.1 0 0 1 174.8 86.8 A28.1 28.1 0 0 1 165.8 138.0 A28.1 28.1 0 0 1 126.0 171.4 A28.1 28.1 0 0 1 74.0 171.4 A28.1 28.1 0 0 1 34.2 138.0 A28.1 28.1 0 0 1 25.2 86.8 A28.1 28.1 0 0 1 51.1 41.8 A28.1 28.1 0 0 1 100.0 24.0 Z',
};

/** The shape behind the hare of a page, a tone darker than its top. The graph paper shows through. */
export function PageEmblem({ page, size }: { page: PageName; size: number }) {
  const shape = SHAPES[page];
  if (!shape) return null;
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Path d={shape} fill={pageStyles[page].emblem} fillOpacity={0.75} strokeLinejoin="round" />
    </Svg>
  );
}
