import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** Animations of position, size by scale and opacity run outside of JavaScript on the phone; the web has no such thing. */
export const nativeDriver = Platform.OS !== 'web';

/** The person asked the phone for less movement: things then change in place. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => mounted && setReduced(on));
    const change = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      mounted = false;
      change.remove();
    };
  }, []);
  return reduced;
}
