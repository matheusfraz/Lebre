import Svg, { Path } from 'react-native-svg';
import { pageStyles, type PageName } from '@/theme';

/** In a 200 x 200 box: a gear for the work, a comic cloud for the chats. */
const SHAPES: Partial<Record<PageName, string>> = {
  work: 'M85.5 21.3 L88.3 2.7 L111.7 2.7 L114.5 21.3 L134.5 27.8 L147.8 14.4 L166.6 28.1 L158.0 44.9 L170.3 61.9 L188.9 58.8 L196.1 81.0 L179.3 89.5 L179.3 110.5 L196.1 119.0 L188.9 141.2 L170.3 138.1 L158.0 155.1 L166.6 171.9 L147.8 185.6 L134.5 172.2 L114.5 178.7 L111.7 197.3 L88.3 197.3 L85.5 178.7 L65.5 172.2 L52.2 185.6 L33.4 171.9 L42.0 155.1 L29.7 138.1 L11.1 141.2 L3.9 119.0 L20.7 110.5 L20.7 89.5 L3.9 81.0 L11.1 58.8 L29.7 61.9 L42.0 44.9 L33.4 28.1 L52.2 14.4 L65.5 27.8 Z',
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
