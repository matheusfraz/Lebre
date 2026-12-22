import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

/** What a CEP tells about a place. Street and neighborhood are null for a CEP that covers a whole city. */
export interface CepAddress {
  zipCode: string;
  street: string | null;
  neighborhood: string | null;
  city: string;
  state: string;
  /** IBGE code of the city (the id in `cities`), when the CEP service gives it (ViaCEP does, BrasilAPI does not). */
  cityId?: number | null;
}

const TIMEOUT_MS = 5_000;

interface ViaCepResponse {
  erro?: boolean | string;
  cep: string;
  logradouro: string;
  /** For a street split into several CEPs, the numbers this one covers: "de 101 a 299 - lado ímpar", "até 9/0010", "2370". */
  complemento?: string;
  bairro: string;
  localidade: string;
  uf: string;
  /** IBGE code of the city. */
  ibge?: string;
}

interface BrasilApiCepResponse {
  cep: string;
  street?: string | null;
  neighborhood?: string | null;
  city: string;
  state: string;
}

/** "36700000" → "36700-000". */
export const formatCep = (digits: string) => `${digits.slice(0, 5)}-${digits.slice(5)}`;
const orNull = (value?: string | null) => value?.trim() || null;
const ibgeCode = (value?: string) => (value && /^\d{7}$/.test(value) ? Number(value) : null);

/** Lowercase, no accents, no street type: "Rua Barão de Cotegipe" → "barao de cotegipe". */
export const normalizeStreet = (street: string) =>
  street
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^(rua|r\.|avenida|av\.?|travessa|tv\.?|praca|alameda|al\.?|rodovia|estrada|beco|largo|ladeira|via)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Whether a house number is in the range ViaCEP gives for one CEP of a street.
 * Understands "de A a B", "de A ao fim", "até B", "lado par/ímpar", "A/B" pairs (odd/even side) and a single number.
 * Undefined when there is no range it can read.
 */
export function numberInRange(range: string | undefined, number: number): boolean | undefined {
  const text = (range ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (!text.trim()) return undefined;
  if (/lado par/.test(text) && number % 2 !== 0) return false;
  if (/lado impar/.test(text) && number % 2 === 0) return false;
  // "699/700": the last number on the odd side / on the even side.
  const side = (pair: string) => {
    const [a, b] = pair.split('/').map(Number);
    return b === undefined || a % 2 === number % 2 ? a : b;
  };
  const n = String.raw`(\d+(?:/\d+)?)`;
  const between = text.match(new RegExp(String.raw`de ${n} a ${n}`));
  if (between) return number >= side(between[1]) && number <= side(between[2]);
  const from = text.match(new RegExp(String.raw`de ${n} ao fim`));
  if (from) return number >= side(from[1]);
  const upTo = text.match(new RegExp(String.raw`ate ${n}`));
  if (upTo) return number <= side(upTo[1]);
  const single = text.match(/^\s*(\d+)\s*$/);
  if (single) return Number(single[1]) === number;
  // Only "lado par" / "lado ímpar", already checked above.
  return /lado (par|impar)/.test(text) ? true : undefined;
}

/**
 * Looks a CEP up in ViaCEP and, when ViaCEP is down, in BrasilAPI. Both are free and need no key.
 * Returns null when the CEP does not exist.
 */
@Injectable()
export class CepService {
  private readonly logger = new Logger(CepService.name);

  async lookup(cep: string): Promise<CepAddress | null> {
    const digits = cep.replace(/\D/g, '');
    if (digits.length !== 8) return null;
    try {
      return await this.viaCep(digits);
    } catch (e) {
      this.logger.warn(`ViaCEP failed: ${(e as Error).message}`);
    }
    try {
      return await this.brasilApi(digits);
    } catch (e) {
      this.logger.warn(`BrasilAPI failed: ${(e as Error).message}`);
      throw new ServiceUnavailableException('CEP lookup is unavailable');
    }
  }

  /**
   * The CEP of a street, for a place found by the phone's location: the phone often gives only the city's
   * general CEP (ending in 000). Asks ViaCEP by state, city and street; when the street has several CEPs,
   * picks the one whose number range holds `number`. Null when ViaCEP knows no such street (or is down:
   * the user then types the CEP).
   */
  async findByStreet(state: string, city: string, street: string, number?: number): Promise<CepAddress | null> {
    const wanted = normalizeStreet(street);
    if (wanted.length < 3) return null;
    let rows: ViaCepResponse[];
    try {
      const url = `https://viacep.com.br/ws/${encodeURIComponent(state)}/${encodeURIComponent(city)}/${encodeURIComponent(wanted)}/json/`;
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const json = (await response.json()) as ViaCepResponse[] | ViaCepResponse;
      rows = Array.isArray(json) ? json : [];
    } catch (e) {
      this.logger.warn(`ViaCEP street search failed: ${(e as Error).message}`);
      return null;
    }
    // ViaCEP matches parts of the name: keep only this very street.
    const same = rows.filter((r) => normalizeStreet(r.logradouro) === wanted);
    const candidates = same.length ? same : rows.length === 1 ? rows : [];
    // The CEP whose range holds the number, else one with no range (the rest of the street), else the first.
    const best =
      (number !== undefined &&
        (candidates.find((r) => numberInRange(r.complemento, number) === true) ??
          candidates.find((r) => numberInRange(r.complemento, number) === undefined))) ||
      candidates[0];
    if (!best) return null;
    const digits = best.cep.replace(/\D/g, '');
    return {
      zipCode: formatCep(digits),
      street: orNull(best.logradouro),
      neighborhood: orNull(best.bairro),
      city: best.localidade,
      state: best.uf,
      cityId: ibgeCode(best.ibge),
    };
  }

  private async viaCep(digits: string): Promise<CepAddress | null> {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const json = (await response.json()) as ViaCepResponse;
    if (json.erro) return null;
    return {
      zipCode: formatCep(digits),
      street: orNull(json.logradouro),
      neighborhood: orNull(json.bairro),
      city: json.localidade,
      state: json.uf,
      cityId: ibgeCode(json.ibge),
    };
  }

  private async brasilApi(digits: string): Promise<CepAddress | null> {
    const response = await fetch(`https://brasilapi.com.br/api/cep/v1/${digits}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`status ${response.status}`);
    const json = (await response.json()) as BrasilApiCepResponse;
    return {
      zipCode: formatCep(digits),
      street: orNull(json.street),
      neighborhood: orNull(json.neighborhood),
      city: json.city,
      state: json.state,
    };
  }
}
