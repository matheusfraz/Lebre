import * as Location from 'expo-location';
import { useState } from 'react';

export interface Place {
  latitude: number;
  longitude: number;
  city?: string;
}

/** The phone's current position and, when found, its city. Throws with a message for the person. */
export function useLocate() {
  const [locating, setLocating] = useState(false);

  async function locate(): Promise<Place> {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Sem permissão de localização.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const [place] = await Location.reverseGeocodeAsync(pos.coords).catch(() => []);
      return { latitude: pos.coords.latitude, longitude: pos.coords.longitude, city: place?.city ?? place?.subregion ?? undefined };
    } finally {
      setLocating(false);
    }
  }

  return { locating, locate };
}
