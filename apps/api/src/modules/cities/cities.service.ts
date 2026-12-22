import { BadRequestException, Injectable } from '@nestjs/common';
import type { City } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service';
import { BusinessRules } from '../../config/business-rules';
import { cityKey } from './city-key';

/** A city as the app shows it: "Leopoldina, MG". */
export interface CityOption {
  id: number;
  name: string;
  state: string;
}

const STATES = new Set([
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
]);

const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

export interface Point {
  latitude: number;
  longitude: number;
}

/**
 * The cities of Brazil (table `cities`, IBGE codes): the search a professional uses to pick where they work,
 * and the city of each address. Professionals and addresses point at a city by id, so two cities with the
 * same name in different states never get mixed.
 */
@Injectable()
export class CitiesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Cities whose name starts with what was typed first, then those that contain it. A trailing state
   * ("juiz de fora mg", "Leopoldina, MG") narrows the list to that state.
   */
  async search(query: string): Promise<CityOption[]> {
    let key = cityKey(query);
    let state: string | undefined;
    const words = key.split(' ');
    const last = words.at(-1)?.toUpperCase();
    if (words.length > 1 && last && STATES.has(last)) {
      state = last;
      key = words.slice(0, -1).join(' ');
    }
    if (!key) return [];
    const escaped = key.replace(/[\\%_]/g, '\\$&');
    const rows = await this.prisma.$queryRaw<CityOption[]>`
      SELECT id, name, state FROM cities
      WHERE search_key LIKE ${`%${escaped}%`} AND (${state ?? null}::text IS NULL OR state = ${state ?? null})
      ORDER BY (search_key LIKE ${`${escaped}%`}) DESC, search_key, state
      LIMIT ${BusinessRules.CITY_SEARCH_LIMIT}
    `;
    return rows;
  }

  /** The city with this id (IBGE code), or a 400 for an id that is not a city. */
  async get(id: number): Promise<City> {
    const city = await this.prisma.city.findUnique({ where: { id } });
    if (!city) throw new BadRequestException('Unknown city');
    return city;
  }

  /**
   * The city of a CEP: by its IBGE code when the CEP service gives one (ViaCEP does), else by name and state.
   * Null when neither is a city of the list.
   */
  async resolve(place: { cityId?: number | null; city: string; state: string }): Promise<City | null> {
    if (place.cityId) {
      const byCode = await this.prisma.city.findUnique({ where: { id: place.cityId } });
      if (byCode) return byCode;
    }
    return this.prisma.city.findUnique({
      where: { searchKey_state: { searchKey: cityKey(place.city), state: place.state.toUpperCase() } },
    });
  }

  /**
   * Where a new address goes on the map. The point the phone found is kept when it is near the city's center;
   * when the phone found none, or put it in another town (its geocoder often fails or picks a street with the
   * same name elsewhere), the city's center is used: professionals serve a whole city, so the exact point
   * is not needed.
   */
  addressPoint(city: City, point?: Partial<Point>): Point {
    if (point?.latitude != null && point?.longitude != null) {
      const given = { latitude: point.latitude, longitude: point.longitude };
      if (distanceKm(given.latitude, given.longitude, city.latitude, city.longitude) <= BusinessRules.ADDRESS_POINT_MAX_KM) return given;
    }
    return { latitude: city.latitude, longitude: city.longitude };
  }
}
