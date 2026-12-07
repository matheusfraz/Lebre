import type { Response } from 'supertest';
import type { TestApp } from './app';
import { Fixtures, Flow } from './fixtures';

/**
 * The cast of every access-control test: the owner of the resources, a stranger (another client),
 * the professional involved, a rival professional who saw the same order, and an outsider professional
 * from another category who never saw it.
 */
export async function buildCast(t: TestApp) {
  const fx = new Fixtures(t);
  const category = await fx.category();
  const otherCategory = await fx.category();
  const owner = await fx.user('Dono');
  const stranger = await fx.user('Estranho');
  return {
    fx,
    flow: new Flow(t),
    category,
    owner,
    ownerAddress: await fx.address(owner, 'Rua do Dono, 10'),
    stranger,
    strangerAddress: await fx.address(stranger, 'Rua do Estranho, 20'),
    pro: await fx.professional(category, 'Pro'),
    rivalPro: await fx.professional(category, 'Rival'),
    outsiderPro: await fx.professional(otherCategory, 'Outsider'),
  };
}

/** Refused either way: 403 (exists, not yours) or 404 (not found for you). Never a 2xx. */
export function expectDenied(res: Response): void {
  if (res.status !== 403 && res.status !== 404) {
    throw new Error(`Expected 403 or 404, got ${res.status}: ${JSON.stringify(res.body)}`);
  }
}
