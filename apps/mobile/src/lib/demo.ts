import type {
  Address,
  AvailableOrder,
  BookingDetail,
  BookingSummary,
  Category,
  CepAddress,
  ConversationSummary,
  Me,
  MyQuote,
  Message,
  OrderDetail,
  OrderSummary,
  ProfessionalProfile,
  ProfessionalSearchResult,
  Quote,
  Subscription,
} from '@lebre/shared';
import { ApiError } from './api-error';

/**
 * Local sample data so the app can be opened and reviewed without the API or Supabase
 * (EXPO_PUBLIC_DEMO_MODE=true, or Supabase not configured). Changes live in memory only.
 */

const ME_ID = 'demo-user';
const now = Date.now();
const hours = (h: number) => new Date(now + h * 3_600_000).toISOString();

const categories: Category[] = [
  ['Elétrica', 'eletrica'],
  ['Pintura', 'pintura'],
  ['Hidráulica', 'hidraulica'],
  ['Alvenaria', 'alvenaria'],
  ['Jardim', 'jardim'],
  ['Montagem', 'montagem'],
  ['Limpeza', 'limpeza'],
  ['Reformas', 'reformas'],
  ['Marido de aluguel', 'marido-de-aluguel'],
  ['Editor de vídeo', 'editor-de-video'],
].map(([name, slug], i) => ({ id: `cat-${i + 1}`, name, slug, icon: null }));

const cat = (slug: string) => categories.find((c) => c.slug === slug)!;

/** Illustrated stand-ins for the photos a client attaches to an order. */
const photo = (bg: string, art: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${bg}"/>${art}</svg>`)}`;
const demoPhotos = {
  outlets: photo('#F3EBDD', '<rect y="230" width="400" height="70" fill="#C9A77C"/><rect x="60" y="150" width="70" height="90" rx="10" fill="#fff" stroke="#111114" stroke-width="5"/><circle cx="85" cy="185" r="7" fill="#111114"/><circle cx="105" cy="185" r="7" fill="#111114"/><rect x="250" y="150" width="70" height="90" rx="10" fill="#fff" stroke="#111114" stroke-width="5"/><circle cx="275" cy="185" r="7" fill="#111114"/><circle cx="295" cy="185" r="7" fill="#111114"/><path d="M285 150 l-8 -30 l14 -10 l-6 -25" stroke="#C8312B" stroke-width="5" fill="none"/>'),
  ceiling: photo('#E9E6F5', '<rect width="400" height="40" fill="#D6D0EE"/><line x1="200" y1="40" x2="200" y2="120" stroke="#111114" stroke-width="5"/><circle cx="200" cy="130" r="18" fill="#FFD23F" stroke="#111114" stroke-width="5"/><path d="M120 250 h160" stroke="#9A97AE" stroke-width="5" stroke-dasharray="12 10"/><text x="200" y="230" font-family="sans-serif" font-size="24" font-weight="700" text-anchor="middle" fill="#5E5C70">ventilador aqui</text>'),
  wall: photo('#F7F3EA', '<rect x="40" y="40" width="320" height="200" fill="#EDE5D3" stroke="#111114" stroke-width="5"/><path d="M60 70 q40 30 10 70 M250 90 q30 40 -10 80 M150 180 q40 10 60 40" stroke="#B9A98A" stroke-width="6" fill="none"/><rect x="0" y="240" width="400" height="60" fill="#A88B66"/>'),
};

const addresses: Address[] = [
  { id: 'addr-1', label: 'Casa', text: 'Rua das Flores, 120', neighborhood: 'Jardim Paulista', city: 'São Paulo', zipCode: '01400-000', complement: 'Apto 42', latitude: -23.5689, longitude: -46.6559 },
  { id: 'addr-2', label: 'Trabalho', text: 'Avenida Paulista, 1000', neighborhood: 'Bela Vista', city: 'São Paulo', zipCode: '01310-100', complement: null, latitude: -23.5649, longitude: -46.6524 },
];

const pros = [
  { id: 'pro-1', name: 'Carlos Mendes', description: 'Eletricista há 12 anos. Instalações, quadros de energia e reparos com garantia.', slugs: ['eletrica', 'reformas'], km: 0.8, rating: 4.9, count: 128, done: 312, verified: true, busy: false },
  { id: 'pro-2', name: 'Ana Ribeiro', description: 'Pintura residencial e textura. Deixo tudo limpo no final.', slugs: ['pintura'], km: 1.6, rating: 4.8, count: 76, done: 140, verified: true, busy: false },
  { id: 'pro-3', name: 'João Batista', description: 'Encanador. Vazamentos, desentupimento e instalação de aquecedor.', slugs: ['hidraulica'], km: 2.3, rating: 4.7, count: 54, done: 98, verified: true, busy: true },
  { id: 'pro-4', name: 'Marina Costa', description: 'Montagem de móveis e pequenos reparos.', slugs: ['montagem', 'reformas'], km: 3.1, rating: null, count: 0, done: 0, verified: false, busy: false },
];

const me: Me = { id: ME_ID, name: 'Matheus', phone: '+5511999990000', email: null, photoUrl: null, professional: { status: 'AVAILABLE', plan: 'STANDARD', verifiedAt: hours(-24 * 30), subscriptionActive: true } };

const target = (proId: string) => ({ userId: proId, user: { name: pros.find((p) => p.id === proId)!.name } });

const orders: (OrderDetail & { _count: { quotes: number } })[] = [
  {
    id: 'order-1', clientId: ME_ID, type: 'OPEN', status: 'NEGOTIATING', urgency: 'WITHIN_7D', createdAt: hours(-5), expiresAt: hours(67), renewed: false,
    description: 'Trocar 4 tomadas da sala e instalar um ventilador de teto no quarto.', category: cat('eletrica'), targetProfessional: null, photoUrls: [demoPhotos.outlets, demoPhotos.ceiling], myQuote: null,
    address: { ...addresses[0] }, _count: { quotes: 2 },
  },
  {
    id: 'order-2', clientId: ME_ID, type: 'DIRECT', status: 'IN_PROGRESS', urgency: 'WITHIN_24H', createdAt: hours(-30), expiresAt: null, renewed: false,
    description: 'Vazamento embaixo da pia da cozinha.', category: cat('hidraulica'), targetProfessional: target('pro-3'), photoUrls: [], myQuote: null,
    address: { ...addresses[0] }, _count: { quotes: 1 },
  },
  {
    id: 'order-3', clientId: ME_ID, type: 'DIRECT', status: 'EXPIRED', urgency: 'WITHIN_7D', createdAt: hours(-6), expiresAt: hours(-2), renewed: false,
    description: 'Pintar a parede da sala (uns 12 m²) de branco gelo.', category: cat('pintura'), targetProfessional: target('pro-2'), photoUrls: [demoPhotos.wall], myQuote: null,
    address: { ...addresses[0] }, _count: { quotes: 0 },
  },
];

const quoteFor = (id: string, orderId: string, proId: string, cents: number, message: string, startIn: number, status: Quote['status'] = 'SENT'): Quote => {
  const p = pros.find((x) => x.id === proId)!;
  return {
    id, orderId, professionalId: proId, amountCents: cents, message, proposedStartDate: hours(startIn), status, createdAt: hours(-2),
    professional: { userId: proId, verifiedAt: p.verified ? hours(-500) : null, user: { name: p.name, photoPath: null }, metrics: p.rating ? { adjustedRating: p.rating, ratingCount: p.count } : null },
  };
};

const quotes: Quote[] = [
  quoteFor('quote-1', 'order-1', 'pro-1', 35000, 'Levo o material. Consigo ir amanhã de manhã.', 18),
  quoteFor('quote-2', 'order-1', 'pro-4', 28000, 'Posso fazer na quinta à tarde.', 70),
  quoteFor('quote-3', 'order-2', 'pro-3', 18000, 'Chego em até 1 hora.', -2, 'ACCEPTED'),
];

const bookings: BookingDetail[] = [
  {
    id: 'booking-1', orderId: 'order-2', clientId: ME_ID, professionalId: 'pro-3', status: 'IN_PROGRESS', scheduledStart: hours(-2), startedAt: hours(-1), completedByProAt: null, confirmedByClientAt: null,
    order: { description: orders[1].description, category: cat('hidraulica'), address: addresses[0] },
    quote: { amountCents: 18000, message: 'Chego em até 1 hora.' },
    client: { id: ME_ID, name: 'Matheus', phone: '+5511999990000' },
    professional: { userId: 'pro-3', user: { name: 'João Batista', phone: '+5511988887777' } },
    reviews: [], conversationId: 'conv-1',
  },
  // A job the demo user does as a professional, for another client: it shows in "Trabalho" and in Pedidos > "Para mim".
  {
    id: 'booking-pro-1', orderId: 'work-1', clientId: 'client-2', professionalId: ME_ID, status: 'SCHEDULED', scheduledStart: hours(26), startedAt: null, completedByProAt: null, confirmedByClientAt: null,
    order: { description: 'Trocar tomadas da cozinha e instalar uma nova para o micro-ondas.', category: cat('eletrica'), address: { ...addresses[0], text: 'Rua Harmonia, 410', neighborhood: 'Vila Madalena' } },
    quote: { amountCents: 22000, message: 'Levo as tomadas novas.' },
    client: { id: 'client-2', name: 'Ana Souza', phone: '+5511966665555' },
    professional: { userId: ME_ID, user: { name: 'Matheus', phone: '+5511999990000' } },
    reviews: [], conversationId: null,
  },
];

const available: AvailableOrder[] = [
  { id: 'avail-1', type: 'OPEN', description: 'Instalar chuveiro elétrico novo e trocar o disjuntor.', urgency: 'WITHIN_24H', created_at: hours(-1), expires_at: hours(71), category: 'Elétrica', neighborhood: 'Pinheiros', distanceKm: 1.2, quote_count: 3, client_cancellations: 0 },
  { id: 'avail-2', type: 'DIRECT', description: 'Revisão da fiação de um apartamento de 2 quartos.', urgency: 'WITHIN_7D', created_at: hours(-0.5), expires_at: hours(3.5), category: 'Elétrica', neighborhood: 'Vila Madalena', distanceKm: 2.4, quote_count: 0, client_cancellations: 0 },
  { id: 'avail-3', type: 'OPEN', description: 'Trocar luminárias do escritório (6 pontos).', urgency: 'WITHIN_30D', created_at: hours(-8), expires_at: hours(64), category: 'Reformas', neighborhood: 'Perdizes', distanceKm: 3.8, quote_count: 1, client_cancellations: 2 },
];

const conversations: ConversationSummary[] = [
  {
    id: 'conv-1', orderId: 'order-2', clientId: ME_ID, professionalId: 'pro-3', lastMessageAt: hours(-1.2),
    order: { id: 'order-2', status: 'IN_PROGRESS', category: { name: 'Hidráulica' } },
    client: { name: 'Matheus' }, professional: { user: { name: 'João Batista' } }, messages: [], _count: { messages: 1 }, activeDeal: null,
  },
  {
    id: 'conv-2', orderId: 'order-1', clientId: ME_ID, professionalId: 'pro-1', lastMessageAt: hours(-1.5),
    order: { id: 'order-1', status: 'NEGOTIATING', category: { name: 'Elétrica' } },
    client: { name: 'Matheus' }, professional: { user: { name: 'Carlos Mendes' } }, messages: [], _count: { messages: 0 }, activeDeal: null,
  },
];

/** Same as the API: one conversation per (client, professional), with or without an order. */
function conversationFor(proId: string, orderId?: string): string {
  const o = orderId ? orders.find((x) => x.id === orderId) : undefined;
  const found = conversations.find((c) => c.professionalId === proId);
  if (found) {
    if (o) Object.assign(found, { orderId: o.id, order: { id: o.id, status: o.status, category: { name: o.category.name } } });
    return found.id;
  }
  const p = pros.find((x) => x.id === proId);
  if (!p) throw new Error('Profissional não encontrado.');
  const conv: ConversationSummary = {
    id: id('conv'), orderId: o?.id ?? null, clientId: ME_ID, professionalId: proId, lastMessageAt: new Date().toISOString(),
    order: o ? { id: o.id, status: o.status, category: { name: o.category.name } } : null,
    client: { name: me.name }, professional: { user: { name: p.name } }, messages: [], _count: { messages: 0 }, activeDeal: null,
  };
  conversations.unshift(conv);
  return conv.id;
}

/** Order or service still running with this professional (same rule as the API). */
function activeDeal(proId: string): ConversationSummary['activeDeal'] {
  const b = bookings.find((x) => x.professionalId === proId && (x.status === 'SCHEDULED' || x.status === 'IN_PROGRESS'));
  if (b) return { orderId: b.orderId, bookingId: b.id };
  const o = orders.find((x) => x.type === 'DIRECT' && x.targetProfessional?.userId === proId && (x.status === 'OPEN' || x.status === 'NEGOTIATING'));
  return o ? { orderId: o.id, bookingId: null } : null;
}

/** Adds a message and moves the conversation to the top, as the API orders by last message. */
function pushMessage(convId: string, msg: Omit<Message, 'id' | 'conversationId' | 'readAt' | 'createdAt' | 'photoPath' | 'bookingId'> & { photoPath?: string | null; bookingId?: string | null }): Message {
  const full: Message = { id: id('m'), conversationId: convId, photoPath: null, bookingId: null, readAt: null, createdAt: new Date().toISOString(), ...msg };
  (messages[convId] ??= []).push(full);
  const conv = conversations.find((c) => c.id === convId);
  if (conv) {
    conv.lastMessageAt = full.createdAt;
    conversations.splice(conversations.indexOf(conv), 1);
    conversations.unshift(conv);
  }
  return full;
}

const messages: Record<string, Message[]> = {
  'conv-1': [
    { id: 'm1', conversationId: 'conv-1', authorId: ME_ID, text: 'Oi João! O vazamento é embaixo da pia.', photoPath: null, orderId: null, bookingId: null, readAt: hours(-3), createdAt: hours(-3) },
    { id: 'm1b', conversationId: 'conv-1', authorId: ME_ID, text: 'Orçamento de R$ 180,00 aceito', photoPath: null, orderId: 'order-2', bookingId: 'booking-1', readAt: hours(-2.5), createdAt: hours(-2.5) },
    { id: 'm2', conversationId: 'conv-1', authorId: 'pro-3', text: 'Já estou a caminho, chego em uns 20 minutos.', photoPath: null, orderId: null, bookingId: null, readAt: null, createdAt: hours(-1.2) },
  ],
  'conv-2': [{ id: 'm3', conversationId: 'conv-2', authorId: 'pro-1', text: 'Oi! As tomadas são de 10A ou 20A?', photoPath: null, orderId: null, bookingId: null, readAt: hours(-1), createdAt: hours(-1.5) }],
};

const subscription: Subscription = { id: 'sub-1', plan: 'STANDARD', status: 'TRIAL', trialEndsAt: hours(24 * 96), nextChargeAt: null, payments: [] };

const summaries = (): OrderSummary[] =>
  orders.map((o) => ({ id: o.id, type: o.type, status: o.status, description: o.description, urgency: o.urgency, createdAt: o.createdAt, expiresAt: o.expiresAt, category: { name: o.category.name, slug: o.category.slug }, targetProfessional: o.targetProfessional, _count: { quotes: quotes.filter((q) => q.orderId === o.id && q.status !== 'WITHDRAWN').length } }));

const bookingSummary = (b: BookingDetail): BookingSummary => ({ id: b.id, orderId: b.orderId, status: b.status, scheduledStart: b.scheduledStart, order: { description: b.order.description, category: { name: b.order.category.name } }, quote: { amountCents: b.quote.amountCents } });

/** The demo user as a professional: what they serve, their "Sobre" and where they work. */
let myCategories = ['eletrica', 'reformas'];
const myPro = { description: 'Eletricista há 8 anos. Instalações, troca de quadro e pequenos reparos.', city: 'São Paulo', radiusKm: 15, baseLatitude: -23.5689, baseLongitude: -46.6559 };
const myProfessional = () => ({
  ...myPro,
  status: me.professional?.status ?? 'AVAILABLE',
  verifiedAt: me.professional?.verifiedAt ?? null,
  createdAt: hours(-24 * 400),
  categories: myCategories.map((s) => ({ category: cat(s) })),
  metrics: { adjustedRating: 4.8, ratingCount: 2 },
  completedBookings: 14,
});
const myReviews = [
  { stars: 5, comment: 'Resolveu o curto na cozinha em meia hora. Muito educado.', createdAt: hours(-50), author: { name: 'Juliana R.' } },
  { stars: 4, comment: 'Bom serviço, chegou no horário.', createdAt: hours(-300), author: { name: 'Marcos P.' } },
];

/** Professionals saved with the heart, oldest first. */
const favorites = new Set<string>();

function profile(id: string): ProfessionalProfile {
  const p = pros.find((x) => x.id === id);
  if (!p) throw new Error('Profissional não encontrado.');
  return {
    userId: p.id, name: p.name, photoUrl: null, description: p.description, city: 'São Paulo', status: p.busy ? 'BUSY' : 'AVAILABLE',
    verifiedAt: p.verified ? hours(-500) : null, createdAt: hours(p.count ? -24 * 400 : -24 * 10),
    categories: p.slugs.map((s) => ({ category: cat(s) })),
    metrics: p.rating ? { adjustedRating: p.rating, ratingCount: p.count } : null,
    reviews: p.count
      ? [
          { stars: 5, comment: 'Pontual, educado e resolveu tudo rápido. Recomendo!', createdAt: hours(-72), author: { name: 'Fernanda L.' } },
          { stars: 5, comment: 'Explicou o problema e cobrou o combinado.', createdAt: hours(-240), author: { name: 'Ricardo M.' } },
          { stars: 4, comment: 'Ótimo serviço, só atrasou um pouco.', createdAt: hours(-600), author: { name: 'Paula S.' } },
        ]
      : [],
    completedBookings: p.done,
  };
}

/** Orders the demo professional already sent a quote for, and the quotes themselves. */
const quotedByMe = new Set<string>(['avail-1']);
const myQuotes: MyQuote[] = [
  {
    id: 'my-quote-1', orderId: 'avail-1', amountCents: 26000, message: 'Instalo hoje à tarde.', proposedStartDate: hours(6), status: 'SENT', createdAt: hours(-0.5),
    order: { id: 'avail-1', type: 'OPEN', status: 'OPEN', description: available[0].description, category: { name: 'Elétrica', slug: 'eletrica' }, client: { name: 'Paula Lima' } },
  },
];

let seq = 100;
const id = (prefix: string) => `${prefix}-${++seq}`;
const delay = () => new Promise((r) => setTimeout(r, 250));

/** CEPs that work offline in the demo. Any other CEP is looked up in ViaCEP, as the API does. */
const demoCeps: Record<string, CepAddress> = {
  '36700526': { zipCode: '36700-526', street: 'Rua C', neighborhood: 'Jardim Imperial', city: 'Leopoldina', state: 'MG' },
  '36010010': { zipCode: '36010-010', street: 'Avenida Barão do Rio Branco', neighborhood: 'Centro', city: 'Juiz de Fora', state: 'MG' },
  // A CEP for a whole city, with no street or neighborhood.
  '36700000': { zipCode: '36700-000', street: null, neighborhood: null, city: 'Leopoldina', state: 'MG' },
};

async function viaCep(digits: string): Promise<CepAddress | null> {
  const json = await fetch(`https://viacep.com.br/ws/${digits}/json/`)
    .then((r) => r.json())
    .catch(() => ({ erro: true }));
  if (json.erro) return null;
  return { zipCode: json.cep, street: json.logradouro || null, neighborhood: json.bairro || null, city: json.localidade, state: json.uf };
}

type Handler = (match: RegExpMatchArray, body: any, query: Record<string, unknown>) => unknown;
const routes: [string, RegExp, Handler][] = [
  ['GET', /^\/users\/me$/, () => me],
  ['PATCH', /^\/users\/me$/, (_m, { photoPath: _path, demoPhotoUri, ...b }) => Object.assign(me, b, demoPhotoUri ? { photoUrl: demoPhotoUri } : {})],
  ['POST', /^\/users\/me\/photo\/upload-url$/, () => ({ path: `demo/${id('photo')}.jpg`, uploadUrl: '' })],
  ['GET', /^\/users\/me\/addresses$/, () => addresses],
  ['DELETE', /^\/users\/me\/addresses\/([^/]+)$/, (m) => {
    // As in the API: an address used by an order stays. The demo orders all use the first one.
    if (m[1] === 'addr-1') throw new ApiError(409, 'Esse endereço está em um pedido seu.');
    addresses.splice(addresses.findIndex((a) => a.id === m[1]), 1);
    return null;
  }],
  ['GET', /^\/users\/me\/reviews$/, () => ({ average: 4.8, count: myReviews.length, reviews: myReviews })],
  ['GET', /^\/users\/me\/addresses\/cep\/(\d{8})$/, async (m) => {
    const found = demoCeps[m[1]] ?? (await viaCep(m[1]));
    if (!found) throw new ApiError(404, 'CEP não encontrado.');
    return found;
  }],
  ['POST', /^\/users\/me\/addresses$/, async (_m, b) => {
    // As in the API: street, neighborhood and city come from the CEP.
    const digits = String(b.zipCode).replace(/\D/g, '');
    const cep = demoCeps[digits] ?? (await viaCep(digits));
    if (!cep) throw new ApiError(400, 'CEP não encontrado.');
    const a: Address = {
      id: id('addr'), label: (b.label as string | undefined) ?? null, zipCode: cep.zipCode, city: cep.city,
      text: `${cep.street ?? b.street}, ${b.number}`, neighborhood: cep.neighborhood ?? (b.neighborhood as string),
      complement: (b.complement as string | undefined) ?? null, latitude: b.latitude as number, longitude: b.longitude as number,
    };
    addresses.push(a);
    return a;
  }],
  ['POST', /^\/users\/me\/devices$/, () => ({})],
  ['GET', /^\/categories$/, () => categories],
  ['GET', /^\/professionals$/, (_m, _b, q) => {
    const slug = categories.find((c) => c.id === q.categoryId)?.slug;
    return pros
      .filter((p) => !slug || p.slugs.includes(slug))
      .map<ProfessionalSearchResult>((p) => ({ id: p.id, name: p.name, photoUrl: null, description: p.description, distanceKm: p.km, rating: p.rating, ratingCount: p.count }));
  }],
  ['POST', /^\/professionals$/, () => { me.professional = { status: 'AVAILABLE', plan: 'STANDARD', verifiedAt: null, subscriptionActive: true }; return me.professional; }],
  ['GET', /^\/professionals\/favorites$/, () =>
    [...favorites].reverse().map((fid) => pros.find((p) => p.id === fid)!).map((p) => ({ id: p.id, name: p.name, photoUrl: null, description: p.description, rating: p.rating, ratingCount: p.count }))],
  ['PUT', /^\/professionals\/([^/]+)\/favorite$/, (m) => { profile(m[1]); favorites.delete(m[1]); favorites.add(m[1]); return { favorite: true }; }],
  ['DELETE', /^\/professionals\/([^/]+)\/favorite$/, (m) => { favorites.delete(m[1]); return { favorite: false }; }],
  ['GET', /^\/professionals\/me$/, () => myProfessional()],
  ['PATCH', /^\/professionals\/me$/, (_m, b) => { Object.assign(myPro, b); return myProfessional(); }],
  ['PUT', /^\/professionals\/me\/categories$/, (_m, b) => {
    myCategories = categories.filter((c) => b.categoryIds.includes(c.id)).map((c) => c.slug);
    return myProfessional();
  }],
  ['GET', /^\/professionals\/([^/]+)$/, (m) => profile(m[1])],
  ['GET', /^\/orders$/, () => summaries()],
  // Orders I already quoted leave the list, as in the API: one quote per professional per order.
  ['GET', /^\/orders\/available$/, () => available.filter((a) => !quotedByMe.has(a.id))],
  ['POST', /^\/orders\/photos\/upload-url$/, () => ({ path: `demo/${id('photo')}.jpg`, uploadUrl: '' })],
  ['POST', /^\/orders$/, (_m, b) => {
    const category = categories.find((c) => c.id === b.categoryId) ?? categories[0];
    const pro = b.type === 'DIRECT' ? pros.find((p) => p.id === b.targetProfessionalId) : undefined;
    if (b.type === 'DIRECT' && (!pro || !pro.slugs.includes(category.slug))) throw new Error('Este profissional não atende essa categoria.');
    if (pro && activeDeal(pro.id)) throw new Error('Você já tem um pedido ativo com este profissional.');
    const address = addresses.find((a) => a.id === b.addressId) ?? addresses[0];
    const order = { id: id('order'), clientId: ME_ID, type: b.type, status: 'OPEN' as const, urgency: b.urgency, createdAt: new Date().toISOString(), expiresAt: hours(b.type === 'DIRECT' ? 4 : 72), renewed: false, description: b.description, category, targetProfessional: pro ? target(pro.id) : null, photoUrls: (b.demoPhotoUris as string[] | undefined) ?? [], myQuote: null, address: { ...address }, _count: { quotes: 0 } };
    orders.unshift(order);
    // Like the API: a direct order is also posted as a card in the chat with the professional.
    if (pro) pushMessage(conversationFor(pro.id, order.id), { authorId: ME_ID, orderId: order.id, text: `Pedido de ${category.name.toLowerCase()}` });
    return order;
  }],
  ['GET', /^\/orders\/([^/]+)$/, (m) => {
    const o = orders.find((x) => x.id === m[1]);
    if (o) return o;
    const a = available.find((x) => x.id === m[1]);
    if (!a) throw new Error('Pedido não encontrado.');
    return { id: a.id, clientId: 'other', type: a.type, status: 'OPEN', urgency: a.urgency, createdAt: a.created_at, expiresAt: a.expires_at, renewed: false, description: a.description, category: categories.find((c) => c.name === a.category)!, targetProfessional: null, photoUrls: [], myQuote: quotedByMe.has(a.id) ? { id: `quote-${a.id}`, status: 'SENT' } : null, clientCancellations: a.client_cancellations, address: { neighborhood: a.neighborhood, city: 'São Paulo' } } satisfies OrderDetail;
  }],
  ['POST', /^\/orders\/([^/]+)\/cancel$/, (m) => { const o = orders.find((x) => x.id === m[1])!; o.status = 'CANCELLED'; return o; }],
  ['POST', /^\/orders\/([^/]+)\/open-to-all$/, (m) => {
    const o = orders.find((x) => x.id === m[1])!;
    if (o.type !== 'DIRECT' || o.status !== 'EXPIRED') throw new Error('Este pedido não pode ser aberto para todos.');
    Object.assign(o, { type: 'OPEN', status: 'OPEN', expiresAt: hours(72) });
    return o;
  }],
  ['POST', /^\/orders\/([^/]+)\/renew$/, (m) => { const o = orders.find((x) => x.id === m[1])!; o.status = 'OPEN'; o.renewed = true; o.expiresAt = hours(72); return o; }],
  ['POST', /^\/orders\/([^/]+)\/demand-alert$/, () => ({})],
  ['GET', /^\/orders\/([^/]+)\/quotes$/, (m) => quotes.filter((q) => q.orderId === m[1] && q.status !== 'WITHDRAWN')],
  ['POST', /^\/orders\/([^/]+)\/quotes$/, (m, b) => {
    if (quotedByMe.has(m[1])) throw new Error('Você já enviou um orçamento para este pedido.');
    quotedByMe.add(m[1]);
    const a = available.find((x) => x.id === m[1]);
    if (a) a.quote_count += 1;
    const quote = { id: id('quote'), orderId: m[1], amountCents: b.amountCents, message: b.message ?? null, proposedStartDate: b.proposedStartDate, status: 'SENT' as const, createdAt: new Date().toISOString() };
    if (a) myQuotes.unshift({ ...quote, order: { id: a.id, type: a.type, status: 'OPEN', description: a.description, category: { name: a.category, slug: categories.find((c) => c.name === a.category)!.slug }, client: { name: 'Cliente do Lebre' } } });
    return quote;
  }],
  ['POST', /^\/quotes\/([^/]+)\/accept$/, (m) => {
    const q = quotes.find((x) => x.id === m[1])!;
    q.status = 'ACCEPTED';
    const o = orders.find((x) => x.id === q.orderId)!;
    o.status = 'CLOSED';
    const p = pros.find((x) => x.id === q.professionalId)!;
    const b: BookingDetail = {
      id: id('booking'), orderId: o.id, clientId: ME_ID, professionalId: p.id, status: 'SCHEDULED', scheduledStart: q.proposedStartDate, startedAt: null, completedByProAt: null, confirmedByClientAt: null,
      order: { description: o.description, category: o.category, address: addresses[0] }, quote: { amountCents: q.amountCents, message: q.message },
      client: { id: ME_ID, name: me.name, phone: me.phone }, professional: { userId: p.id, user: { name: p.name, phone: '+5511977776666' } }, reviews: [],
      conversationId: conversationFor(p.id, o.id),
    };
    bookings.unshift(b);
    pushMessage(b.conversationId!, { authorId: ME_ID, orderId: o.id, bookingId: b.id, text: `Orçamento de ${(q.amountCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} aceito` });
    return b;
  }],
  ['GET', /^\/quotes\/mine$/, () => myQuotes],
  ['POST', /^\/quotes\/([^/]+)\/reject$/, (m) => { const q = quotes.find((x) => x.id === m[1])!; q.status = 'REJECTED'; return q; }],
  ['GET', /^\/bookings$/, (_m, _b, q) =>
    bookings.filter((b) => (q.as === 'professional' ? b.professionalId === ME_ID : b.clientId === ME_ID)).map(bookingSummary)],
  ['GET', /^\/bookings\/([^/]+)$/, (m) => bookings.find((b) => b.id === m[1])],
  ['POST', /^\/bookings\/([^/]+)\/(start|done|confirm|cancel|incidents)$/, (m, b) => {
    const booking = bookings.find((x) => x.id === m[1])!;
    const t = new Date().toISOString();
    if (m[2] === 'start') Object.assign(booking, { status: 'IN_PROGRESS', startedAt: t });
    if (m[2] === 'done') Object.assign(booking, { completedByProAt: t });
    if (m[2] === 'confirm') Object.assign(booking, { status: 'COMPLETED', confirmedByClientAt: t });
    if (m[2] === 'cancel') Object.assign(booking, { status: 'CANCELLED', cancelledById: ME_ID, cancelReason: b?.reason ?? null, cancelledAt: t });
    if (m[2] === 'incidents' && b?.type === 'NO_SHOW') Object.assign(booking, { status: 'NO_SHOW' });
    const order = orders.find((o) => o.id === booking.orderId);
    const orderStatus = { IN_PROGRESS: 'IN_PROGRESS', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED' } as const;
    if (order && booking.status in orderStatus) order.status = orderStatus[booking.status as keyof typeof orderStatus];
    return booking;
  }],
  ['POST', /^\/bookings\/([^/]+)\/reviews$/, (m, b) => { bookings.find((x) => x.id === m[1])?.reviews.push({ authorId: ME_ID, stars: b.stars }); return {}; }],
  ['GET', /^\/conversations$/, () => conversations.map((c) => ({ ...c, messages: (messages[c.id] ?? []).slice(-1), activeDeal: activeDeal(c.professionalId) }))],
  ['GET', /^\/conversations\/([^/]+)\/messages$/, (m) => messages[m[1]] ?? []],
  ['POST', /^\/conversations$/, (_m, b) => ({ id: conversationFor(b.professionalId as string) })],
  ['POST', /^\/conversations\/([^/]+)\/messages$/, (m, b) => pushMessage(m[1], { authorId: ME_ID, text: b.text ?? null, photoPath: b.photoPath ?? null, orderId: null })],
  ['GET', /^\/subscriptions\/me$/, () => subscription],
  ['POST', /^\/subscriptions\/me\/activate$/, () => Object.assign(subscription, { status: 'ACTIVE', nextChargeAt: subscription.trialEndsAt })],
  ['PATCH', /^\/subscriptions\/me\/plan$/, (_m, b) => { subscription.plan = b.plan; if (me.professional) me.professional.plan = b.plan; return subscription; }],
  ['POST', /^\/subscriptions\/me\/cancel$/, () => { if (me.professional) me.professional.subscriptionActive = false; return Object.assign(subscription, { status: 'CANCELLED' }); }],
];

export const demoUserId = ME_ID;

export async function demoRequest<T>(method: string, path: string, body: unknown, query: Record<string, unknown> = {}): Promise<T> {
  await delay();
  for (const [m, pattern, handler] of routes) {
    if (m !== method) continue;
    const match = path.match(pattern);
    if (match) return structuredClone(await handler(match, body, query)) as T;
  }
  throw new Error(`Modo demonstração: ${method} ${path} não está disponível.`);
}
