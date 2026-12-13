import { BadRequestException } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';

const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

/** True when the point is inside one of the cities Lebre serves. */
export function isInServiceArea(latitude: number, longitude: number): boolean {
  return BusinessRules.SERVICE_AREAS.some((area) => distanceKm(latitude, longitude, area.latitude, area.longitude) <= area.radiusKm);
}

export function assertInServiceArea(latitude: number, longitude: number): void {
  if (!isInServiceArea(latitude, longitude)) throw new BadRequestException('Lebre does not serve this area yet');
}

/** Lowercase, without accents or extra spaces, to compare city names typed or returned by a CEP. */
const normalize = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

/** The served city with this name, spelled as in SERVICE_AREAS ("juiz de fora" → "Juiz de Fora"), or null. */
export function servedCity(name: string): string | null {
  const wanted = normalize(name);
  return BusinessRules.SERVICE_AREAS.find((area) => normalize(area.city) === wanted)?.city ?? null;
}

export function assertServedCity(name: string): string {
  const city = servedCity(name);
  if (!city) throw new BadRequestException('Lebre does not serve this city yet');
  return city;
}

export interface Point {
  latitude: number;
  longitude: number;
}

/**
 * Where a new address goes on the map. The point the phone found is kept when it is inside the area of
 * the CEP's own city (or, for a city Lebre does not serve, inside any served area, as before). When the
 * phone found none, or put it somewhere else (its geocoder often fails or picks a street with the same
 * name in another town), a served city's center is used instead: professionals serve a whole city, so
 * the exact point only bounds where addresses can be saved. Throws when the city is not served.
 */
export function addressPoint(city: string, point?: Partial<Point>): Point {
  const area = BusinessRules.SERVICE_AREAS.find((a) => normalize(a.city) === normalize(city));
  const given = point?.latitude != null && point?.longitude != null ? { latitude: point.latitude, longitude: point.longitude } : null;
  if (area) {
    if (given && distanceKm(given.latitude, given.longitude, area.latitude, area.longitude) <= area.radiusKm) return given;
    return { latitude: area.latitude, longitude: area.longitude };
  }
  if (!given) throw new BadRequestException('Lebre does not serve this area yet');
  assertInServiceArea(given.latitude, given.longitude);
  return given;
}
