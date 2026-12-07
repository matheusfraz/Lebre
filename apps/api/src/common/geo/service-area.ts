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
