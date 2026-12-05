import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface GeocodeResult {
  latitude: number;
  longitude: number;
  formattedAddress: string;
  neighborhood?: string;
  city?: string;
}

interface GoogleGeocodeResponse {
  status: string;
  results: {
    formatted_address: string;
    geometry: { location: { lat: number; lng: number } };
    address_components: { long_name: string; types: string[] }[];
  }[];
}

/** Turns a typed address or CEP into coordinates (Google Geocoding API). */
@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);
  private readonly apiKey?: string;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('GOOGLE_GEOCODING_API_KEY');
  }

  async geocode(address: string): Promise<GeocodeResult> {
    if (!this.apiKey) throw new ServiceUnavailableException('Geocoding is not configured');
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('address', address);
    url.searchParams.set('region', 'br');
    url.searchParams.set('language', 'pt-BR');
    url.searchParams.set('key', this.apiKey);

    const response = await fetch(url);
    const json = (await response.json()) as GoogleGeocodeResponse;
    const first = json.results?.[0];
    if (json.status !== 'OK' || !first) {
      this.logger.warn(`Geocoding returned ${json.status}`);
      throw new BadRequestException('Address not found');
    }
    const component = (type: string) => first.address_components.find((c) => c.types.includes(type))?.long_name;
    return {
      latitude: first.geometry.location.lat,
      longitude: first.geometry.location.lng,
      formattedAddress: first.formatted_address,
      neighborhood: component('sublocality') ?? component('sublocality_level_1'),
      city: component('administrative_area_level_2') ?? component('locality'),
    };
  }
}
