import type { CepAddress } from '../../src/integrations/cep/cep.service';

/** The CEPs the tests use. Any other CEP does not exist. Nothing is sent to ViaCEP or BrasilAPI. */
export const TEST_CEPS: Record<string, CepAddress> = {
  // One CEP for the whole city: no street, no neighborhood.
  '36700000': { zipCode: '36700-000', street: null, neighborhood: null, city: 'Leopoldina', state: 'MG' },
  '36700100': { zipCode: '36700-100', street: 'Rua do Teste', neighborhood: 'Centro', city: 'Leopoldina', state: 'MG' },
};

export class FakeCepService {
  async lookup(cep: string): Promise<CepAddress | null> {
    return TEST_CEPS[cep.replace(/\D/g, '')] ?? null;
  }
}
