import { Image } from 'expo-image';
import { useWindowDimensions, View } from 'react-native';
import type { PageName } from '@/theme';
import { PageEmblem } from './PageEmblem';
import { isLettered } from './pageLetteringPaths';

interface Hare {
  source: number;
  /** Side of the (square) picture on a 390 pt wide phone. */
  size: number;
  /** Part of its height that shows above the card, from the ears down. */
  show: number;
  /** Part of its width that shows, from the left: less than 1 leaves out what the hare holds in front of it. */
  crop: number;
  right: number;
}

/** The hare in the color of each page. The profile has the person's photo instead. */
const HARES: Partial<Record<PageName, Hare>> = {
  home: { source: require('../../assets/images/hare-hello.png'), size: 172, show: 0.79, crop: 1, right: 4 },
  orders: { source: require('../../assets/images/hare-urgent.png'), size: 158, show: 0.82, crop: 1, right: 14 },
  work: { source: require('../../assets/images/hare-electrician.png'), size: 176, show: 0.73, crop: 0.72, right: 30 },
  chats: { source: require('../../assets/images/hare-gardener.png'), size: 196, show: 0.63, crop: 0.76, right: 14 },
};

/** Pushes the cut edge of the hare a little under the card, where the round corners cannot show it. */
const TUCK = 10;

/** Middle of the head in every picture, from its left and top. */
const HEAD = { x: 0.47, y: 0.42 };
/** Side of the shape behind the hare, by the size of its picture. */
const EMBLEM = 1.12;

/** Height a page's top needs above its first card for the hare to fit. */
export function useHareHeight(page: PageName): number {
  const { width } = useWindowDimensions();
  const hare = HARES[page];
  return hare ? Math.round(hare.size * hare.show * Math.min(1, width / 390)) : 0;
}

/** The hare that peeks from behind the first card of a page. `overlap`: how much of that card is over the colored top. */
export function PageHare({ page, overlap }: { page: PageName; overlap: number }) {
  const { width } = useWindowDimensions();
  const hare = HARES[page];
  if (!hare) return null;
  const size = Math.round(hare.size * Math.min(1, width / 390));
  const emblem = Math.round(size * EMBLEM);
  return (
    <>
      {isLettered(page) && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            right: hare.right + size * (hare.crop - HEAD.x) - emblem / 2,
            bottom: overlap + size * (hare.show - HEAD.y) - emblem / 2,
          }}
        >
          <PageEmblem page={page} size={emblem} />
        </View>
      )}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: 'absolute',
          right: hare.right,
          bottom: overlap - TUCK,
          width: size * hare.crop,
          height: size * hare.show + TUCK,
          overflow: 'hidden',
        }}
      >
        <Image source={hare.source} style={{ width: size, height: size }} contentFit="contain" />
      </View>
    </>
  );
}
