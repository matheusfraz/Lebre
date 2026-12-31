import { createTestApp, type TestApp } from '../support/app';
import { testPhone } from '../support/fixtures';
import { buildCast, expectDenied } from '../support/scenario';

describe('Access control: orders and quotes', () => {
  let t: TestApp;
  let c: Awaited<ReturnType<typeof buildCast>>;
  let orderId: string;
  let quoteId: string;
  let rivalQuoteId: string;

  beforeAll(async () => {
    t = await createTestApp();
    c = await buildCast(t);
    orderId = (await c.flow.openOrder(c.owner, c.category, c.ownerAddress)).id;
    quoteId = (await c.flow.quote(c.pro, orderId)).id;
    rivalQuoteId = (await c.flow.quote(c.rivalPro, orderId, 40_000)).id;
  });

  afterAll(() => t.close());

  const order = () => t.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const quote = (id: string) => t.prisma.quote.findUniqueOrThrow({ where: { id } });

  describe('orders', () => {
    it('another client cannot read the order', async () => {
      const res = await (await t.as(c.stranger)).get(`/orders/${orderId}`);
      expectDenied(res);
      expect(JSON.stringify(res.body)).not.toContain('Rua do Dono');
    });

    it('a professional who never saw the order cannot read it', async () => {
      expectDenied(await (await t.as(c.outsiderPro)).get(`/orders/${orderId}`));
    });

    it('a professional who can see the order gets only neighborhood and city, not the address', async () => {
      const res = await (await t.as(c.rivalPro)).get(`/orders/${orderId}`);
      expect(res.status).toBe(200);
      expect(res.body.address).toEqual({ neighborhood: 'Centro', city: 'Leopoldina' });
      expect(JSON.stringify(res.body)).not.toContain('Rua do Dono');
    });

    it('the owner reads the full order', async () => {
      const res = await (await t.as(c.owner)).get(`/orders/${orderId}`);
      expect(res.status).toBe(200);
      expect(res.body.address.text).toBe('Rua do Dono, 10');
    });

    it("another client's order list does not include it", async () => {
      const res = await (await t.as(c.stranger)).get('/orders');
      expect(res.status).toBe(200);
      expect(res.body.map((o: { id: string }) => o.id)).not.toContain(orderId);
    });

    it.each(['cancel', 'reopen', 'demand-alert'])('another client cannot %s the order', async (action) => {
      expectDenied(await (await t.as(c.stranger)).post(`/orders/${orderId}/${action}`));
    });

    it('the professionals who quoted cannot cancel the order', async () => {
      expectDenied(await (await t.as(c.pro)).post(`/orders/${orderId}/cancel`));
      expect((await order()).status).toBe('NEGOTIATING');
    });

    it("an order cannot be created on someone else's address", async () => {
      const res = await (await t.as(c.stranger)).post('/orders').send({
        type: 'OPEN',
        categoryId: c.category,
        addressId: c.ownerAddress,
        description: 'Pedido no endereço de outra pessoa',
      });
      expectDenied(res);
    });

    it('an order cannot use photos uploaded by someone else', async () => {
      const upload = await (await t.as(c.owner)).post('/orders/photos/upload-url');
      expect(upload.status).toBe(201);
      const res = await (await t.as(c.stranger)).post('/orders').send({
        type: 'OPEN',
        categoryId: c.category,
        addressId: c.strangerAddress,
        description: 'Pedido com a foto de outra pessoa',
        photoPaths: [upload.body.path],
      });
      expect(res.status).toBe(400);
    });

    it('a client without a professional profile cannot list available orders', async () => {
      expect((await (await t.as(c.stranger)).get('/orders/available')).status).toBe(403);
    });

    it("a professional's available list does not show orders they cannot see", async () => {
      const res = await (await t.as(c.outsiderPro)).get('/orders/available');
      expect(res.status).toBe(200);
      expect(res.body.map((o: { id: string }) => o.id)).not.toContain(orderId);
    });
  });

  describe('quotes', () => {
    it('a client without a professional profile cannot quote', async () => {
      const res = await (
        await t.as(c.stranger)
      )
        .post(`/orders/${orderId}/quotes`)
        .send({ amountCents: 10_000, starts: [new Date(Date.now() + 86_400_000).toISOString()] });
      expect(res.status).toBe(403);
    });

    it('a professional who never saw the order cannot quote it', async () => {
      const res = await (
        await t.as(c.outsiderPro)
      )
        .post(`/orders/${orderId}/quotes`)
        .send({ amountCents: 10_000, starts: [new Date(Date.now() + 86_400_000).toISOString()] });
      expectDenied(res);
    });

    it("another client sees none of the order's quotes", async () => {
      const res = await (await t.as(c.stranger)).get(`/orders/${orderId}/quotes`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it("a professional sees only their own quote, not the rival's", async () => {
      const res = await (await t.as(c.rivalPro)).get(`/orders/${orderId}/quotes`);
      expect(res.status).toBe(200);
      expect(res.body.map((q: { id: string }) => q.id)).toEqual([rivalQuoteId]);
    });

    it('the owner sees every quote', async () => {
      const res = await (await t.as(c.owner)).get(`/orders/${orderId}/quotes`);
      expect(res.body.map((q: { id: string }) => q.id).sort()).toEqual([quoteId, rivalQuoteId].sort());
    });

    it("a professional's own list does not include the rival's quote", async () => {
      const res = await (await t.as(c.rivalPro)).get('/quotes/mine');
      expect(res.status).toBe(200);
      expect(res.body.map((q: { id: string }) => q.id)).toEqual([rivalQuoteId]);
    });

    it("a professional's own list shows the client's name and photo, but not the phone or the address", async () => {
      const owner = await t.prisma.user.update({ where: { id: c.owner }, data: { phone: testPhone() } });
      const res = await (await t.as(c.rivalPro)).get('/quotes/mine');
      expect(res.status).toBe(200);
      expect(res.body[0].order.client).toEqual({ name: owner.name, photoUrl: null, deletedAt: null });
      expect(JSON.stringify(res.body)).not.toContain(owner.phone!.slice(-8));
      expect(JSON.stringify(res.body)).not.toContain('Rua do Dono');
    });

    it.each(['accept', 'reject'])('another client cannot %s a quote', async (action) => {
      expectDenied(
        await (
          await t.as(c.stranger)
        )
          .post(`/quotes/${quoteId}/${action}`)
          .send(action === 'accept' ? { start: new Date().toISOString() } : {}),
      );
      expect((await quote(quoteId)).status).toBe('SENT');
    });

    it.each(['accept', 'reject'])('a professional cannot %s their own or a rival quote', async (action) => {
      expectDenied(
        await (await t.as(c.pro)).post(`/quotes/${quoteId}/${action}`).send(action === 'accept' ? { start: new Date().toISOString() } : {}),
      );
      expectDenied(
        await (
          await t.as(c.pro)
        )
          .post(`/quotes/${rivalQuoteId}/${action}`)
          .send(action === 'accept' ? { start: new Date().toISOString() } : {}),
      );
      expect((await quote(quoteId)).status).toBe('SENT');
      expect((await quote(rivalQuoteId)).status).toBe('SENT');
    });

    it("a professional cannot withdraw a rival's quote", async () => {
      expectDenied(await (await t.as(c.pro)).post(`/quotes/${rivalQuoteId}/withdraw`));
      expect((await quote(rivalQuoteId)).status).toBe('SENT');
    });

    it("the client cannot withdraw a professional's quote", async () => {
      expectDenied(await (await t.as(c.owner)).post(`/quotes/${quoteId}/withdraw`));
      expect((await quote(quoteId)).status).toBe('SENT');
    });

    it('nothing above changed the order', async () => {
      expect((await order()).status).toBe('NEGOTIATING');
      expect(await t.prisma.booking.count({ where: { orderId } })).toBe(0);
    });
  });
});
