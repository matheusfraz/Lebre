import * as Location from 'expo-location';
import { Platform } from 'react-native';

const TIMEOUT_MS = 6_000;

export interface Point {
  latitude: number;
  longitude: number;
}

/** Resolves null after `ms`: Android 13+ geocoder sometimes never answers. */
const within = <T>(promise: Promise<T>, ms: number) =>
  Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);

/**
 * Where an address is on the map, by the phone's geocoder, or null. Only a nicety: without it the API
 * saves the address at its city's center, since professionals serve a whole city.
 * On Android the geocoder refuses to run without the location permission (so it is tried only when the
 * user already gave it, never asking here) and often finds nothing for a long text with neighborhood and
 * CEP: it is asked the short form first, then without the number.
 */
export async function geocodeAddress(a: {
  street: string;
  number?: string;
  neighborhood: string;
  city: string;
  state: string;
}): Promise<Point | null> {
  if (Platform.OS === 'android') {
    const { status } = await Location.getForegroundPermissionsAsync().catch(() => ({ status: 'denied' }));
    if (status !== 'granted') return null;
  }
  const city = `${a.city} - ${a.state}, Brasil`;
  const tries = [a.number ? `${a.street}, ${a.number}, ${city}` : null, `${a.street}, ${a.neighborhood}, ${city}`].filter(
    Boolean,
  ) as string[];
  for (const text of tries) {
    const found = await within(
      Location.geocodeAsync(text).catch(() => []),
      TIMEOUT_MS,
    );
    const hit = found?.[0];
    if (hit) return { latitude: hit.latitude, longitude: hit.longitude };
  }
  return null;
}
