import { SERVICE_CITIES, type ServiceCity } from '@lebre/shared';

const normalize = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/** The served city with this name ("juiz de fora" → "Juiz de Fora"), or undefined when Lebre does not serve it yet. */
export function servedCityOf(name: string | undefined | null): ServiceCity | undefined {
  if (!name) return undefined;
  return SERVICE_CITIES.find((c) => normalize(c) === normalize(name));
}
