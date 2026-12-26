import { createTestApp, type TestApp } from '../support/app';
import { buildCast, expectDenied } from '../support/scenario';

describe('Access control: bookings (services) and reviews', () => {
  let t: TestApp;
  let c: Awaited<ReturnType<typeof buildCast>>;
  let bookingId: string;

  beforeAll(async () => {
    t = await createTestApp();
    c = await buildCast(t);
    bookingId = (await c.flow.booking(c.owner, c.pro, c.category, c.ownerAddress)).booking.id;
  });

  afterAll(() => t.close());

  const booking = () => t.prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });

  describe('bookings', () => {
    it('another client cannot read the booking (it has the address and phones)', async () => {
      const res = await (await t.as(c.stranger)).get(`/bookings/${bookingId}`);
      expectDenied(res);
      expect(JSON.stringify(res.body)).not.toContain('Rua do Dono');
    });

    it('a rival professional cannot read the booking', async () => {
      expectDenied(await (await t.as(c.rivalPro)).get(`/bookings/${bookingId}`));
    });

    it('both sides can read the booking', async () => {
      for (const user of [c.owner, c.pro]) {
        const res = await (await t.as(user)).get(`/bookings/${bookingId}`);
        expect(res.status).toBe(200);
        expect(res.body.order.address.text).toBe('Rua do Dono, 10');
        // The accepted quote as the professional sent it: price, message, proposed start and when it was sent.
        expect(res.body.quote).toMatchObject({
          amountCents: 35_000,
          message: 'Levo o material.',
          proposedStartDate: expect.any(String),
          createdAt: expect.any(String),
        });
      }
    });

    it("other users' booking lists do not include it", async () => {
      for (const [user, as] of [
        [c.stranger, 'client'],
        [c.stranger, 'professional'],
        [c.rivalPro, 'professional'],
        [c.pro, 'client'],
      ] as const) {
        const res = await (await t.as(user)).get(`/bookings?as=${as}`);
        expect(res.status).toBe(200);
        expect(res.body.map((b: { id: string }) => b.id)).not.toContain(bookingId);
      }
    });

    it.each(['done', 'contest'])('a rival professional cannot %s the booking', async (action) => {
      expectDenied(await (await t.as(c.rivalPro)).post(`/bookings/${bookingId}/${action}`));
    });

    it.each(['done', 'contest'])('a client cannot %s the booking (professional only)', async (action) => {
      expect((await (await t.as(c.stranger)).post(`/bookings/${bookingId}/${action}`)).status).toBe(403);
      expect((await (await t.as(c.owner)).post(`/bookings/${bookingId}/${action}`)).status).toBe(403);
    });

    it('only the client can confirm the booking', async () => {
      expectDenied(await (await t.as(c.stranger)).post(`/bookings/${bookingId}/confirm`));
      expectDenied(await (await t.as(c.pro)).post(`/bookings/${bookingId}/confirm`));
    });

    it('only the client can say it is not finished yet', async () => {
      expectDenied(await (await t.as(c.stranger)).post(`/bookings/${bookingId}/not-done`));
      expectDenied(await (await t.as(c.pro)).post(`/bookings/${bookingId}/not-done`));
    });

    it('only the client can report a problem', async () => {
      expectDenied(await (await t.as(c.stranger)).post(`/bookings/${bookingId}/incidents`).send({ type: 'LATE' }));
      expectDenied(await (await t.as(c.pro)).post(`/bookings/${bookingId}/incidents`).send({ type: 'LATE' }));
    });

    it('someone outside the booking cannot cancel it', async () => {
      expectDenied(await (await t.as(c.stranger)).post(`/bookings/${bookingId}/cancel`).send({ reason: 'Não é meu serviço' }));
      expectDenied(await (await t.as(c.rivalPro)).post(`/bookings/${bookingId}/cancel`).send({ reason: 'Não é meu serviço' }));
    });

    it('nothing above changed the booking', async () => {
      const b = await booking();
      expect(b.status).toBe('SCHEDULED');
      expect(b.completedByProAt).toBeNull();
      expect(b.notDoneAt).toBeNull();
      expect(b.cancelledById).toBeNull();
      expect(await t.prisma.incident.count({ where: { bookingId } })).toBe(0);
    });
  });

  describe('reviews', () => {
    it('nobody reviews before the job is completed', async () => {
      const res = await (await t.as(c.owner)).post(`/bookings/${bookingId}/reviews`).send({ stars: 5 });
      expect(res.status).toBe(400);
    });

    it('someone outside the booking cannot review it once completed', async () => {
      await c.flow.complete(c.owner, c.pro, bookingId);
      expectDenied(await (await t.as(c.stranger)).post(`/bookings/${bookingId}/reviews`).send({ stars: 1, comment: 'Avaliação falsa' }));
      expectDenied(await (await t.as(c.rivalPro)).post(`/bookings/${bookingId}/reviews`).send({ stars: 1, comment: 'Avaliação falsa' }));
      expect(await t.prisma.review.count({ where: { bookingId } })).toBe(0);
    });

    it('a review always targets the other side, whatever the body says', async () => {
      const res = await (
        await t.as(c.owner)
      )
        .post(`/bookings/${bookingId}/reviews`)
        .send({ stars: 5, targetId: c.rivalPro, authorId: c.stranger });
      // Extra fields are refused by validation, so a review cannot be redirected.
      expect(res.status).toBe(400);
      expect(await t.prisma.review.count({ where: { bookingId } })).toBe(0);
    });
  });
});
