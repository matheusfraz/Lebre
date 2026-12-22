/**
 * How city names are compared: lowercase, without accents, anything else than letters and digits as one
 * space. "Santa Bárbara D'Oeste" → "santa barbara d oeste". The migration that created `cities` stores
 * this key (`search_key`) and uses the same rule in SQL.
 */
export function cityKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
