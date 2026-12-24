import Svg, { Path } from 'react-native-svg';
import { pageStyles, type PageName } from '@/theme';

/** In a 200 x 200 box: a burst for what was called for, a gear for the work, a comic cloud for the chats. */
const SHAPES: Partial<Record<PageName, string>> = {
  orders:
    'M100.0 2.0 L116.9 25.9 L142.5 11.7 L147.4 40.6 L176.6 38.9 L168.5 67.0 L195.5 78.2 L176.0 100.0 L195.5 121.8 L168.5 133.0 L176.6 161.1 L147.4 159.4 L142.5 188.3 L116.9 174.1 L100.0 198.0 L83.1 174.1 L57.5 188.3 L52.6 159.4 L23.4 161.1 L31.5 133.0 L4.5 121.8 L24.0 100.0 L4.5 78.2 L31.5 67.0 L23.4 38.9 L52.6 40.6 L57.5 11.7 L83.1 25.9 Z',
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
