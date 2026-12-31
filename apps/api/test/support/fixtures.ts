import type { Response } from 'supertest';
import { randomInt, randomUUID } from 'node:crypto';
import type { TestApp } from './app';

/**
 * Cities of the `cities` table the tests use (id = IBGE code, center as in the table). Two of them share a
 * name in different states, to check that only the id matches.
 */
export const CITIES = {
  Leopoldina: { id: 3138401, name: 'Leopoldina', state: 'MG', latitude: -21.5296, longitude: -42.6421 },
  'Juiz de Fora': { id: 3136702, name: 'Juiz de Fora', state: 'MG', latitude: -21.7595, longitude: -43.3398 },
  Cataguases: { id: 3115300, name: 'Cataguases', state: 'MG', latitude: -21.3924, longitude: -42.6896 },
  'Bom Jesus RS': { id: 4302303, name: 'Bom Jesus', state: 'RS', latitude: -28.6697, longitude: -50.4295 },
  'Bom Jesus SC': { id: 4202537, name: 'Bom Jesus', state: 'SC', latitude: -26.7326, longitude: -52.3919 },
} as const;
export type TestCity = keyof typeof CITIES;

const pointOf = (city: TestCity) => ({ latitude: CITIES[city].latitude, longitude: CITIES[city].longitude });
export const LEOPOLDINA = pointOf('Leopoldina');
export const JUIZ_DE_FORA = pointOf('Juiz de Fora');

/** A mobile number no other test account has (one account per number). */
export const testPhone = () => `+55329${String(randomInt(100_000_000)).padStart(8, '0')}`;

/** Data set up straight in the database, so each test only goes through the API for what it checks. */
export class Fixtures {
  constructor(private readonly t: TestApp) {}

  async user(name = 'Cliente'): Promise<string> {
    const user = await this.t.prisma.user.create({ data: { id: randomUUID(), name: `${name} ${short()}` } });
    return user.id;
  }

  async admin(): Promise<string> {
    const user = await this.t.prisma.user.create({ data: { id: randomUUID(), name: `Admin ${short()}`, isAdmin: true } });
    return user.id;
  }

  /** A category only this test uses, so order waves reach only the professionals the test creates. */
  async category(): Promise<string> {
    const s = short();
    const category = await this.t.prisma.category.create({ data: { name: `Categoria ${s}`, slug: `categoria-${s}` } });
    return category.id;
  }

  /** Verified professional (phone confirmed by SMS) on a free trial, available, serving the category in a city (Leopoldina by default). */
  async professional(categoryId: string, name = 'Profissional', city: TestCity = 'Leopoldina'): Promise<string> {
    const id = await this.user(name);
    await this.t.prisma.user.update({ where: { id }, data: { phone: testPhone(), phoneVerifiedAt: new Date() } });
    const trialEndsAt = new Date(Date.now() + 90 * 86_400_000);
    await this.t.prisma.professionalProfile.create({
      data: {
        userId: id,
        cityId: CITIES[city].id,
        city: CITIES[city].name,
        state: CITIES[city].state,
        verifiedAt: new Date(),
        categories: { create: [{ categoryId }] },
        metrics: { create: {} },
        subscription: { create: { trialEndsAt } },
      },
    });
    return id;
  }

  async address(userId: string, text = 'Rua das Flores, 120', city: TestCity = 'Leopoldina'): Promise<string> {
    const c = CITIES[city];
    const address = await this.t.prisma.address.create({
      data: {
        userId,
        label: 'Casa',
        text,
        neighborhood: 'Centro',
        city: c.name,
        state: c.state,
        cityId: c.id,
        latitude: c.latitude,
        longitude: c.longitude,
      },
    });
    return address.id;
  }
}

/** Builds orders, quotes and bookings through the API, the way the app does. */
export class Flow {
  constructor(private readonly t: TestApp) {}

  async openOrder(
    clientId: string,
    categoryId: string,
    addressId: string,
    description = 'Trocar o chuveiro do banheiro, parou de esquentar.',
  ) {
    const res = await (await this.t.as(clientId)).post('/orders').send({ type: 'OPEN', categoryId, addressId, description });
    expect(res.status).toBe(201);
    return res.body as { id: string; status: string };
  }

  async quote(proId: string, orderId: string, amountCents = 35_000) {
    const res = await (
      await this.t.as(proId)
    )
      .post(`/orders/${orderId}/quotes`)
      .send({ amountCents, message: 'Levo o material.', starts: [inDays(2).toISOString()] });
    expect(res.status).toBe(201);
    return res.body as { id: string; status: string };
  }

  /** The client picks this day and hour, or the first one of the quote. */
  async tryAccept(clientId: string, quoteId: string, start?: Date): Promise<Response> {
    const picked = start ?? (await this.t.prisma.quoteStart.findFirstOrThrow({ where: { quoteId }, orderBy: { start: 'asc' } })).start;
    return (await this.t.as(clientId)).post(`/quotes/${quoteId}/accept`).send({ start: picked.toISOString() });
  }

  async accept(clientId: string, quoteId: string, start?: Date) {
    const res = await this.tryAccept(clientId, quoteId, start);
    expect(res.status).toBe(201);
    return res.body as { id: string; status: string; orderId: string };
  }

  /** Open order, one quote from the professional, accepted by the client. */
  async booking(clientId: string, proId: string, categoryId: string, addressId: string) {
    const order = await this.openOrder(clientId, categoryId, addressId);
    const quote = await this.quote(proId, order.id);
    const booking = await this.accept(clientId, quote.id);
    return { order, quote, booking };
  }

  /** The booked time was a moment ago, today. */
  async arrive(bookingId: string) {
    await this.t.prisma.booking.update({ where: { id: bookingId }, data: { scheduledStart: new Date() } });
  }

  /** The professional arrived and typed the client's code. */
  async start(proId: string, bookingId: string) {
    await this.arrive(bookingId);
    const { code } = await this.t.prisma.bookingCode.findUniqueOrThrow({ where: { bookingId } });
    const res = await (await this.t.as(proId)).post(`/bookings/${bookingId}/start`).send({ code });
    expect(res.status).toBe(201);
    return res.body as { startedAt: string };
  }

  /** The day came and both finished it: reviews are open. */
  async complete(clientId: string, proId: string, bookingId: string) {
    await this.start(proId, bookingId);
    expect((await (await this.t.as(proId)).post(`/bookings/${bookingId}/done`)).status).toBe(201);
    expect((await (await this.t.as(clientId)).post(`/bookings/${bookingId}/confirm`)).status).toBe(201);
  }
}

export const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

/** A valid CPF from its first 9 digits. */
export function cpfFrom(base: number): string {
  const digits = String(base).padStart(9, '0').split('').map(Number);
  for (const length of [9, 10]) {
    const rest = (digits.slice(0, length).reduce((acc, d, i) => acc + d * (length + 1 - i), 0) * 10) % 11;
    digits.push(rest === 10 ? 0 : rest);
  }
  return digits.join('');
}

const short = () => randomUUID().slice(0, 8);
