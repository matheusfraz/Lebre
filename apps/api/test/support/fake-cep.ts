import { normalizeStreet, type CepAddress } from '../../src/integrations/cep/cep.service';

/** The CEPs the tests use. Any other CEP does not exist. Nothing is sent to ViaCEP or BrasilAPI. */
export const TEST_CEPS: Record<string, CepAddress> = {
  // One CEP for the whole city: no street, no neighborhood.
  '36700000': { zipCode: '36700-000', street: null, neighborhood: null, city: 'Leopoldina', state: 'MG' },
  '36700100': { zipCode: '36700-100', street: 'Rua do Teste', neighborhood: 'Centro', city: 'Leopoldina', state: 'MG' },
  '36010000': { zipCode: '36010-000', street: 'Rua Halfeld', neighborhood: 'Centro', city: 'Juiz de Fora', state: 'MG' },
  // Another city, given with its IBGE code as ViaCEP does.
  '36770000': {
    zipCode: '36770-000',
    street: 'Rua Coronel Vieira',
    neighborhood: 'Centro',
    city: 'Cataguases',
    state: 'MG',
    cityId: 3115300,
  },
  // Two cities with the same name in different states (RS and SC), given without a code as BrasilAPI does.
  '95290000': { zipCode: '95290-000', street: 'Rua Coronel Theodomiro', neighborhood: 'Centro', city: 'Bom Jesus', state: 'RS' },
  '89824000': { zipCode: '89824-000', street: 'Rua Santa Catarina', neighborhood: 'Centro', city: 'Bom Jesus', state: 'SC' },
  // A city that is not in the list (a CEP service with a misspelled or new name).
  '11111000': { zipCode: '11111-000', street: 'Rua Nova', neighborhood: 'Centro', city: 'Cidade Inventada', state: 'SP' },
};

export class FakeCepService {
  async lookup(cep: string): Promise<CepAddress | null> {
    return TEST_CEPS[cep.replace(/\D/g, '')] ?? null;
  }

  /** Only the streets above that have their own CEP. */
  async findByStreet(state: string, city: string, street: string): Promise<CepAddress | null> {
    const wanted = normalizeStreet(street);
    return (
      Object.values(TEST_CEPS).find((c) => c.street && normalizeStreet(c.street) === wanted && c.city === city && c.state === state) ?? null
    );
  }
}
