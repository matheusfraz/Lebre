import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, useWindowDimensions, View } from 'react-native';
import type { PageName } from '@/theme';
import { nativeDriver, useReducedMotion } from './motion';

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

/** The hare of each page. The profile has the person's photo instead. */
const HARES: Partial<Record<PageName, Hare>> = {
  home: { source: require('../../assets/images/hare-hello.png'), size: 172, show: 0.79, crop: 1, right: 4 },
  orders: { source: require('../../assets/images/hare-pointing.png'), size: 158, show: 0.82, crop: 1, right: 14 },
  work: { source: require('../../assets/images/hare-electrician.png'), size: 176, show: 0.73, crop: 0.72, right: 30 },
  chats: { source: require('../../assets/images/hare-hello.png'), size: 180, show: 0.77, crop: 1, right: 6 },
  leaving: { source: require('../../assets/images/hare-crying.png'), size: 196, show: 0.8, crop: 1, right: 2 },
};

/** Pushes the cut edge of the hare a little under the card, where the round corners cannot show it. */
const TUCK = 10;
const JUMP = 16;

/** Height a page's top needs above its first card for the hare to fit. */
export function useHareHeight(page: PageName): number {
  const { width } = useWindowDimensions();
  const hare = HARES[page];
  return hare ? Math.round(hare.size * hare.show * Math.min(1, width / 390)) : 0;
}

/**
 * The hare that peeks from behind the first card of a page: it jumps up each time the page opens. `overlap`: how much of that card is over the colored top.
 */
export function PageHare({ page, overlap }: { page: PageName; overlap: number }) {
  const { width } = useWindowDimensions();
  const hare = HARES[page];
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  // 0 hidden behind the card, 1 in place.
  const [up] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!focused) return up.setValue(0);
    if (reduced) return up.setValue(1);
    const jump = Animated.spring(up, { toValue: 1, speed: 9, bounciness: 9, delay: 90, useNativeDriver: nativeDriver });
    jump.start();
    return () => jump.stop();
  }, [up, focused, reduced]);
  if (!hare) return null;
  const size = Math.round(hare.size * Math.min(1, width / 390));
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        right: hare.right,
        bottom: overlap - TUCK,
        width: size * hare.crop,
        // Room above for the jump, which goes a little past its place.
        height: size * hare.show + TUCK + JUMP,
        paddingTop: JUMP,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={{ transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [size * hare.show + TUCK, 0] }) }] }}
      >
        <Image source={hare.source} style={{ width: size, height: size }} contentFit="contain" />
      </Animated.View>
    </View>
  );
}
