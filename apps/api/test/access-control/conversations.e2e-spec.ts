import { createTestApp, type TestApp } from '../support/app';
import { buildCast, expectDenied } from '../support/scenario';

describe('Access control: conversations and messages', () => {
  let t: TestApp;
  let c: Awaited<ReturnType<typeof buildCast>>;
  let conversationId: string;
  let strangerConversationId: string;

  beforeAll(async () => {
    t = await createTestApp();
    c = await buildCast(t);
    // The quote opens the chat between the owner and the professional.
    const order = await c.flow.openOrder(c.owner, c.category, c.ownerAddress);
    await c.flow.quote(c.pro, order.id);
    conversationId = (
      await t.prisma.conversation.findUniqueOrThrow({ where: { clientId_professionalId: { clientId: c.owner, professionalId: c.pro } } })
    ).id;
    const sent = await (await t.as(c.owner)).post(`/conversations/${conversationId}/messages`).send({ text: 'Mensagem privada do dono' });
    expect(sent.status).toBe(201);

    const started = await (await t.as(c.stranger)).post('/conversations').send({ professionalId: c.rivalPro });
    expect(started.status).toBe(201);
    strangerConversationId = started.body.id;
  });

  afterAll(() => t.close());

  it('another client cannot read the messages', async () => {
    const res = await (await t.as(c.stranger)).get(`/conversations/${conversationId}/messages`);
    expectDenied(res);
    expect(JSON.stringify(res.body)).not.toContain('Mensagem privada');
  });

  it('another professional cannot read the messages', async () => {
    expectDenied(await (await t.as(c.rivalPro)).get(`/conversations/${conversationId}/messages`));
  });

  it('an outsider reading does not mark messages as read', async () => {
    await (await t.as(c.rivalPro)).get(`/conversations/${conversationId}/messages`);
    expect(await t.prisma.message.count({ where: { conversationId, readAt: { not: null } } })).toBe(0);
  });

  it('an outsider cannot send a message into the conversation', async () => {
    expectDenied(await (await t.as(c.stranger)).post(`/conversations/${conversationId}/messages`).send({ text: 'Intruso' }));
    expect(await t.prisma.message.count({ where: { conversationId, text: 'Intruso' } })).toBe(0);
  });

  it('an outsider cannot get a photo upload link for the conversation', async () => {
    expectDenied(await (await t.as(c.stranger)).post(`/conversations/${conversationId}/photos/upload-url`));
  });

  it('a participant cannot attach a photo uploaded to another conversation', async () => {
    const upload = await (await t.as(c.stranger)).post(`/conversations/${strangerConversationId}/photos/upload-url`);
    expect(upload.status).toBe(201);
    const res = await (await t.as(c.owner)).post(`/conversations/${conversationId}/messages`).send({ photoPath: upload.body.path });
    expect(res.status).toBe(400);
  });

  it("other users' conversation lists do not include it", async () => {
    for (const user of [c.stranger, c.rivalPro, c.outsiderPro]) {
      const res = await (await t.as(user)).get('/conversations');
      expect(res.status).toBe(200);
      expect(res.body.map((x: { id: string }) => x.id)).not.toContain(conversationId);
    }
  });

  it('both participants can read the conversation', async () => {
    for (const user of [c.owner, c.pro]) {
      const res = await (await t.as(user)).get(`/conversations/${conversationId}/messages`);
      expect(res.status).toBe(200);
      expect(res.body.some((m: { text: string }) => m.text === 'Mensagem privada do dono')).toBe(true);
    }
  });

  it('nobody can start a conversation with themselves', async () => {
    expect((await (await t.as(c.pro)).post('/conversations').send({ professionalId: c.pro })).status).toBe(400);
  });

  it('starting a conversation with someone who is not a professional fails', async () => {
    expectDenied(await (await t.as(c.stranger)).post('/conversations').send({ professionalId: c.owner }));
  });
});
