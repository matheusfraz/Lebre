import { randomUUID } from 'node:crypto';
import type { TestApp } from './app';

/** Leopoldina and Juiz de Fora, the cities Lebre serves. */
export const LEOPOLDINA = { latitude: -21.5297, longitude: -42.6432 };
export const JUIZ_DE_FORA = { latitude: -21.7642, longitude: -43.3496 };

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
  async professional(categoryId: string, name = 'Profissional', city: 'Leopoldina' | 'Juiz de Fora' = 'Leopoldina'): Promise<string> {
    const id = await this.user(name);
    await this.t.prisma.user.update({ where: { id }, data: { phone: '+5532999990000', phoneVerifiedAt: new Date() } });
    const trialEndsAt = new Date(Date.now() + 90 * 86_400_000);
    await this.t.prisma.professionalProfile.create({
      data: {
        userId: id,
        city,
        verifiedAt: new Date(),
        categories: { create: [{ categoryId }] },
        metrics: { create: {} },
        subscription: { create: { trialEndsAt } },
      },
    });
    return id;
  }

  async address(userId: string, text = 'Rua das Flores, 120', city: 'Leopoldina' | 'Juiz de Fora' = 'Leopoldina'): Promise<string> {
    const point = city === 'Leopoldina' ? LEOPOLDINA : JUIZ_DE_FORA;
    const address = await this.t.prisma.address.create({
      data: { userId, label: 'Casa', text, neighborhood: 'Centro', city, ...point },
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
    const res = await (
      await this.t.as(clientId)
    )
      .post('/orders')
      .send({ type: 'OPEN', categoryId, addressId, description, urgency: 'WITHIN_7D' });
    expect(res.status).toBe(201);
    return res.body as { id: string; status: string };
  }

  async quote(proId: string, orderId: string, amountCents = 35_000) {
    const res = await (
      await this.t.as(proId)
    )
      .post(`/orders/${orderId}/quotes`)
      .send({ amountCents, message: 'Levo o material.', proposedStartDate: inDays(2).toISOString() });
    expect(res.status).toBe(201);
    return res.body as { id: string; status: string };
  }

  async accept(clientId: string, quoteId: string) {
    const res = await (await this.t.as(clientId)).post(`/quotes/${quoteId}/accept`);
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

  /** Started, marked done and confirmed: reviews are open. */
  async complete(clientId: string, proId: string, bookingId: string) {
    const pro = await this.t.as(proId);
    expect((await pro.post(`/bookings/${bookingId}/start`)).status).toBe(201);
    expect((await pro.post(`/bookings/${bookingId}/done`)).status).toBe(201);
    expect((await (await this.t.as(clientId)).post(`/bookings/${bookingId}/confirm`)).status).toBe(201);
  }
}

export const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

const short = () => randomUUID().slice(0, 8);
