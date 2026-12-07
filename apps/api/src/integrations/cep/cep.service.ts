import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

/** What a CEP tells about a place. Street and neighborhood are null for a CEP that covers a whole city. */
export interface CepAddress {
  zipCode: string;
  street: string | null;
  neighborhood: string | null;
  city: string;
  state: string;
}

const TIMEOUT_MS = 5_000;

interface ViaCepResponse {
  erro?: boolean | string;
  cep: string;
  logradouro: string;
  bairro: string;
  localidade: string;
  uf: string;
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

  private async viaCep(digits: string): Promise<CepAddress | null> {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const json = (await response.json()) as ViaCepResponse;
    if (json.erro) return null;
    return { zipCode: formatCep(digits), street: orNull(json.logradouro), neighborhood: orNull(json.bairro), city: json.localidade, state: json.uf };
  }

  private async brasilApi(digits: string): Promise<CepAddress | null> {
    const response = await fetch(`https://brasilapi.com.br/api/cep/v1/${digits}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`status ${response.status}`);
    const json = (await response.json()) as BrasilApiCepResponse;
    return { zipCode: formatCep(digits), street: orNull(json.street), neighborhood: orNull(json.neighborhood), city: json.city, state: json.state };
  }
}
