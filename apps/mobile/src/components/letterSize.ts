import { Platform, useWindowDimensions } from 'react-native';

/** Many Android phones come set one step above the normal letter size. Up to here the app keeps its own size. */
const USUAL_STEP = 1.15;
/** Size of the letters up to the usual step, compared to the theme: the one the app was approved with, on an iPhone. */
const USUAL_SIZE = 0.88;
/** From this setting on, the letters are as big as the person asked for, less the usual step. */
const BIG_STEP = 1.5;

function sizeFor(setting: number): number {
  if (setting <= USUAL_STEP) return Math.min(USUAL_SIZE, setting);
  const followed = setting / USUAL_STEP;
  if (setting >= BIG_STEP) return followed;
  const way = (setting - USUAL_STEP) / (BIG_STEP - USUAL_STEP);
  return USUAL_SIZE + way * (BIG_STEP / USUAL_STEP - USUAL_SIZE);
}

/**
 * On Android, how much to multiply the letters by; the text then takes `allowFontScaling={false}`. The phone's own
 * scaling can't be used: it never goes under 1 when limited, and since Android 14 it grows small letters more than big
 * ones. `undefined` on an iPhone, which scales the text by itself.
 */
export function useAndroidLetterSize(): number | undefined {
  const { fontScale } = useWindowDimensions();
  return Platform.OS === 'android' ? sizeFor(fontScale) : undefined;
}
