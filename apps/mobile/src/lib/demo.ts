import type {
  City,
  Address,
  AppNotification,
  AvailableOrder,
  BookingDetail,
  BookingSummary,
  Category,
  CepAddress,
  ConversationSummary,
  LegalDocument,
  LegalDocumentContent,
  Me,
  MeProfessional,
  MyQuote,
  MyReport,
  Message,
  OrderDetail,
  OrderSummary,
  ProfessionalProfile,
  WorkPhoto,
  ProfessionalNameResult,
  ProfessionalSearchResult,
  PublicUserProfile,
  Quote,
  PixDue,
  Subscription,
} from '@lebre/shared';
import { CLIENT_RATING_MIN_REVIEWS, FREE_UNTIL, LATE_TOLERANCE_MINUTES, REVIEW_WINDOW_DAYS } from '@lebre/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError } from './api-error';

/**
 * Local sample data so the app can be opened and reviewed without the API or Supabase
 * (EXPO_PUBLIC_DEMO_MODE=true, or Supabase not configured). Changes live in memory only.
 */

const ME_ID = 'demo-user';
const now = Date.now();
const hours = (h: number) => new Date(now + h * 3_600_000).toISOString();
/** The end of the day, `days` from today. */
const dayEnd = (days: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  d.setHours(23, 59, 59, 0);
  return d.toISOString();
};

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
  ['Reforço escolar', 'reforco-escolar'],
  ['Esteticista', 'esteticista'],
].map(([name, slug], i) => ({ id: `cat-${i + 1}`, name, slug, icon: null }));

const cat = (slug: string) => categories.find((c) => c.slug === slug)!;

/** Illustrated stand-ins for the photos a client attaches to an order. */
const photo = (bg: string, art: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${bg}"/>${art}</svg>`)}`;
const demoPhotos = {
  outlets: photo(
    '#F3EBDD',
    '<rect y="230" width="400" height="70" fill="#C9A77C"/><rect x="60" y="150" width="70" height="90" rx="10" fill="#fff" stroke="#111114" stroke-width="5"/><circle cx="85" cy="185" r="7" fill="#111114"/><circle cx="105" cy="185" r="7" fill="#111114"/><rect x="250" y="150" width="70" height="90" rx="10" fill="#fff" stroke="#111114" stroke-width="5"/><circle cx="275" cy="185" r="7" fill="#111114"/><circle cx="295" cy="185" r="7" fill="#111114"/><path d="M285 150 l-8 -30 l14 -10 l-6 -25" stroke="#C8312B" stroke-width="5" fill="none"/>',
  ),
  ceiling: photo(
    '#E9E6F5',
    '<rect width="400" height="40" fill="#D6D0EE"/><line x1="200" y1="40" x2="200" y2="120" stroke="#111114" stroke-width="5"/><circle cx="200" cy="130" r="18" fill="#FFD23F" stroke="#111114" stroke-width="5"/><path d="M120 250 h160" stroke="#9A97AE" stroke-width="5" stroke-dasharray="12 10"/><text x="200" y="230" font-family="sans-serif" font-size="24" font-weight="700" text-anchor="middle" fill="#5E5C70">ventilador aqui</text>',
  ),
  wall: photo(
    '#F7F3EA',
    '<rect x="40" y="40" width="320" height="200" fill="#EDE5D3" stroke="#111114" stroke-width="5"/><path d="M60 70 q40 30 10 70 M250 90 q30 40 -10 80 M150 180 q40 10 60 40" stroke="#B9A98A" stroke-width="6" fill="none"/><rect x="0" y="240" width="400" height="60" fill="#A88B66"/>',
  ),
};

/** Finished work of the sample professionals. */
const workPhoto = (id: string, caption: string | null, bg: string, art: string): WorkPhoto => {
  const url = photo(bg, art);
  return { id, caption, thumbUrl: url, url };
};
const demoWork: Record<string, WorkPhoto[]> = {
  'pro-1': [
    workPhoto(
      'work-1',
      'Quadro de energia trocado, 1 dia',
      '#DCEBF5',
      '<rect x="110" y="40" width="180" height="220" rx="12" fill="#fff" stroke="#111114" stroke-width="6"/><g fill="#6C47F5" stroke="#111114" stroke-width="4"><rect x="135" y="70" width="28" height="50"/><rect x="172" y="70" width="28" height="50"/><rect x="209" y="70" width="28" height="50"/><rect x="135" y="140" width="28" height="50"/><rect x="172" y="140" width="28" height="50"/><rect x="209" y="140" width="28" height="50"/></g><path d="M135 225 h130" stroke="#1E9E5A" stroke-width="8"/>',
    ),
    workPhoto(
      'work-2',
      'Luzes da cozinha',
      '#FFF1C9',
      '<rect width="400" height="45" fill="#E8D9A8"/><g stroke="#111114" stroke-width="5"><path d="M100 45 v60 M200 45 v60 M300 45 v60"/><path d="M70 135 l30 -30 l30 30z M170 135 l30 -30 l30 30z M270 135 l30 -30 l30 30z" fill="#6C47F5"/><rect x="40" y="215" width="320" height="85" fill="#C9A77C"/></g>',
    ),
    workPhoto(
      'work-3',
      null,
      '#E4F5E9',
      '<rect y="230" width="400" height="70" fill="#B98F62"/><rect x="130" y="70" width="140" height="120" rx="14" fill="#fff" stroke="#111114" stroke-width="6"/><circle cx="175" cy="130" r="9" fill="#111114"/><circle cx="225" cy="130" r="9" fill="#111114"/>',
    ),
  ],
  'pro-2': [
    workPhoto(
      'work-4',
      'Pintura de sala, 2 dias',
      '#C7B8FF',
      '<rect y="230" width="400" height="70" fill="#C9A77C"/><rect x="70" y="150" width="190" height="90" rx="18" fill="#FFD23F" stroke="#111114" stroke-width="6"/><rect x="290" y="60" width="70" height="90" fill="#fff" stroke="#111114" stroke-width="6"/>',
    ),
    workPhoto(
      'work-5',
      'Textura na fachada',
      '#A9E4FF',
      '<rect x="60" y="100" width="280" height="200" fill="#FFB8A2" stroke="#111114" stroke-width="6"/><path d="M40 105 L200 25 L360 105z" fill="#C8312B" stroke="#111114" stroke-width="6"/><rect x="170" y="190" width="60" height="110" fill="#fff" stroke="#111114" stroke-width="6"/>',
    ),
    workPhoto(
      'work-6',
      'Quarto de bebê',
      '#B9F2D0',
      '<rect y="230" width="400" height="70" fill="#E0C49E"/><path d="M0 120 h400" stroke="#fff" stroke-width="14"/><rect x="120" y="160" width="160" height="85" fill="#fff" stroke="#111114" stroke-width="6"/><path d="M150 160 v85 M185 160 v85 M220 160 v85 M250 160 v85" stroke="#111114" stroke-width="5"/>',
    ),
    workPhoto(
      'work-7',
      'Portão com esmalte novo',
      '#F3EBDD',
      '<rect x="60" y="70" width="280" height="200" fill="#5433D6" stroke="#111114" stroke-width="6"/><path d="M110 70 v200 M160 70 v200 M200 70 v200 M240 70 v200 M290 70 v200" stroke="#111114" stroke-width="5"/>',
    ),
  ],
};
const myWork: WorkPhoto[] = [];
let workCount = 0;

/** Where the sample orders and services happen. */
const SAMPLE_ADDRESS: Address = {
  id: 'addr-1',
  label: 'Casa',
  text: 'Rua das Flores, 120',
  neighborhood: 'Jardim Paulista',
  city: 'São Paulo',
  state: 'SP',
  zipCode: '01400-000',
  complement: 'Apto 42',
  latitude: -23.5689,
  longitude: -46.6559,
  isDefault: true,
  cityId: 3550308,
};

/**
 * A few cities for the city search (the API has all 5,571 of Brazil, GET /cities). Two named Bom Jesus,
 * as in the real list, to see the state telling them apart.
 */
const DEMO_CITIES: City[] = [
  { id: 3138401, name: 'Leopoldina', state: 'MG' },
  { id: 3136702, name: 'Juiz de Fora', state: 'MG' },
  { id: 3115300, name: 'Cataguases', state: 'MG' },
  { id: 3143906, name: 'Muriaé', state: 'MG' },
  { id: 3106200, name: 'Belo Horizonte', state: 'MG' },
  { id: 3304557, name: 'Rio de Janeiro', state: 'RJ' },
  { id: 3550308, name: 'São Paulo', state: 'SP' },
  { id: 4302303, name: 'Bom Jesus', state: 'RS' },
  { id: 4202537, name: 'Bom Jesus', state: 'SC' },
  { id: 2201903, name: 'Bom Jesus', state: 'PI' },
];
const foldName = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
/** The demo city of a CEP: by its IBGE code when ViaCEP gave one, else by name and state. */
const demoCityId = (cep: { city: string; state: string; ibge?: string }) =>
  (cep.ibge ? Number(cep.ibge) : undefined) ??
  DEMO_CITIES.find((c) => c.state === cep.state && foldName(c.name) === foldName(cep.city))?.id ??
  0;
/** A city by id: one of the list, or the city of one of the user's addresses (any city ViaCEP knows). */
const demoCity = (cityId: unknown): City | undefined => {
  const a = addresses.find((x) => x.cityId === cityId);
  return DEMO_CITIES.find((c) => c.id === cityId) ?? (a && a.state ? { id: a.cityId, name: a.city, state: a.state } : undefined);
};

/** When the demo user can send another feedback. */
let feedbackNextAt: string | null = null;

/** The demo user's own addresses: empty until the sign-up asks for the first one. */
const addresses: Address[] = [];

interface DemoPro {
  id: string;
  name: string;
  description: string;
  slugs: string[];
  city: string;
  km: number;
  rating: number | null;
  count: number;
  done: number;
  verified: boolean;
  busy: boolean;
}

const pros: DemoPro[] = [
  {
    id: 'pro-1',
    name: 'Carlos Mendes',
    city: 'Leopoldina',
    description: 'Eletricista há 12 anos. Instalações, quadros de energia e reparos com garantia.',
    slugs: ['eletrica', 'reformas'],
    km: 0.8,
    rating: 4.9,
    count: 128,
    done: 312,
    verified: true,
    busy: false,
  },
  {
    id: 'pro-2',
    name: 'Ana Ribeiro',
    city: 'Leopoldina',
    description: 'Pintura residencial e textura. Deixo tudo limpo no final.',
    slugs: ['pintura'],
    km: 1.6,
    rating: 4.8,
    count: 76,
    done: 140,
    verified: true,
    busy: false,
  },
  {
    id: 'pro-3',
    name: 'João Batista',
    city: 'Leopoldina',
    description: 'Encanador. Vazamentos, desentupimento e instalação de aquecedor.',
    slugs: ['hidraulica'],
    km: 2.3,
    rating: 4.7,
    count: 54,
    done: 98,
    verified: true,
    busy: true,
  },
  {
    id: 'pro-4',
    name: 'Marina Costa',
    city: 'Leopoldina',
    description: 'Montagem de móveis e pequenos reparos.',
    slugs: ['montagem', 'reformas'],
    km: 3.1,
    rating: null,
    count: 0,
    done: 0,
    verified: false,
    busy: false,
  },
];

/** What each kind of professional says about their work; generated professionals take turns. */
const DESCRIPTIONS: Record<string, string[]> = {
  eletrica: [
    'Eletricista residencial. Tomadas, chuveiros, disjuntores e quadros de energia.',
    'Instalações elétricas novas e reparos com garantia de 90 dias.',
    'Eletricista predial. Atendo condomínios e comércios.',
  ],
  pintura: [
    'Pintura interna e externa, textura e grafiato.',
    'Pintor há 15 anos. Massa corrida, lixamento e acabamento fino.',
    'Pinto portões, grades e fachadas. Material por conta do cliente ou meu.',
  ],
  hidraulica: [
    "Encanador. Vazamentos, caixas d'água e descargas.",
    'Desentupimento de pias, ralos e esgoto, sem quebrar.',
    'Instalação de aquecedores, torneiras e registros.',
  ],
  alvenaria: [
    'Pedreiro. Muros, calçadas, contrapiso e reboco.',
    'Assentamento de piso e revestimento. Trabalho caprichado.',
    'Pequenas obras e reparos em alvenaria, com orçamento na hora.',
  ],
  jardim: [
    'Jardineiro. Corte de grama, poda e limpeza de quintal.',
    'Paisagismo e manutenção de jardins residenciais.',
    'Poda de árvores e retirada de entulho verde.',
  ],
  montagem: [
    'Montador de móveis de todas as marcas. Levo as ferramentas.',
    'Montagem e desmontagem para mudança, com cuidado.',
    'Instalo prateleiras, cortinas, quadros e suportes de TV.',
  ],
  limpeza: [
    'Faxina residencial completa, com produtos inclusos.',
    'Limpeza pós-obra e pós-mudança.',
    'Diarista com 8 anos de experiência e boas referências.',
  ],
  reformas: [
    'Reformas de banheiro e cozinha do início ao fim.',
    'Coordeno a obra toda: alvenaria, elétrica, hidráulica e pintura.',
    'Gesso, drywall e forro. Reformas rápidas e limpas.',
  ],
  'marido-de-aluguel': [
    'Pequenos consertos da casa: torneira, tomada, chuveiro e fechadura.',
    'Faço aqueles reparos que vão ficando para depois.',
    'Instalações rápidas e consertos gerais, no mesmo dia.',
  ],
  'editor-de-video': [
    'Edição de vídeos para redes sociais, com legenda e trilha.',
    'Edito vídeos de casamento, aniversário e eventos.',
    'Vídeos institucionais e para lojas, com motion simples.',
  ],
  'reforco-escolar': [
    'Reforço do 1º ao 5º ano: leitura, escrita e matemática.',
    'Aulas de matemática e física para o ensino fundamental II e médio.',
    'Reforço escolar e ajuda com tarefas, em casa ou online. Preparo para provas.',
  ],
  esteticista: [
    'Limpeza de pele, peeling e hidratação facial.',
    'Design de sobrancelhas, depilação e drenagem linfática.',
    'Massagem relaxante e modeladora, em domicílio ou no meu espaço.',
  ],
};
const FIRST_NAMES = [
  'Lucas',
  'Juliana',
  'Rafael',
  'Camila',
  'Bruno',
  'Patrícia',
  'Diego',
  'Fernanda',
  'Thiago',
  'Aline',
  'Gustavo',
  'Renata',
  'Marcelo',
  'Larissa',
  'Eduardo',
  'Beatriz',
  'André',
  'Vanessa',
  'Paulo',
  'Simone',
  'Rodrigo',
  'Letícia',
  'Fábio',
  'Carolina',
];
const LAST_NAMES = [
  'Silva',
  'Souza',
  'Oliveira',
  'Pereira',
  'Almeida',
  'Ferreira',
  'Rodrigues',
  'Gomes',
  'Martins',
  'Araújo',
  'Barbosa',
  'Rocha',
  'Cardoso',
  'Teixeira',
  'Moreira',
  'Lopes',
  'Nunes',
  'Freitas',
  'Campos',
  'Pinto',
];

/** Fills every category up to this many professionals, so lists and filters can be tested. */
const PROS_PER_CATEGORY = 10;
let generated = 0;
for (const { slug } of categories) {
  const lines = DESCRIPTIONS[slug] ?? [];
  for (let n = pros.filter((p) => p.slugs.includes(slug)).length; n < PROS_PER_CATEGORY; n++) {
    const i = generated++;
    // Fixed pattern instead of random numbers: the same demo every time it opens.
    const isNew = i % 7 === 3;
    const count = isNew ? 0 : 5 + ((i * 37) % 180);
    pros.push({
      id: `pro-g${i + 1}`,
      name: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 7 + Math.floor(i / FIRST_NAMES.length)) % LAST_NAMES.length]}`,
      description: lines[i % lines.length] ?? '',
      slugs: [slug],
      city: i % 3 === 2 ? 'Juiz de Fora' : 'Leopoldina',
      km: Math.round((0.5 + ((i * 13) % 140) / 10) * 10) / 10,
      rating: isNew ? null : Math.round((4.2 + ((i * 11) % 8) / 10) * 10) / 10,
      count,
      done: isNew ? 0 : count + ((i * 5) % 40),
      verified: !isNew && i % 4 !== 1,
      busy: i % 6 === 5,
    });
  }
}

/**
 * A new account: the e-mail comes from the sign-in, name, phone and address from the sign-up steps.
 * It becomes a professional (and sees the sample work) at the end of the sign-up or from the profile.
 */
const me: Omit<Me, 'onboarded' | 'pendingConsents'> = {
  id: ME_ID,
  name: null,
  phone: null,
  phoneVerifiedAt: null,
  email: null,
  photoUrl: null,
  createdAt: hours(0),
  professional: null,
  suspension: null,
  notices: [],
};

/** The versions this account accepted. The demo texts below stand in for the ones the API serves. */
let acceptedLegal: Partial<Record<LegalDocument, string>> = {};
const DEMO_LEGAL: Record<LegalDocument, LegalDocumentContent> = {
  terms: {
    document: 'terms',
    title: 'Termos de Uso',
    version: 'demo-1',
    text: 'Esta é a demonstração do Lebre. Com a API ligada, aqui aparece o texto completo dos **Termos de Uso**.\n\n## Resumo\n\n- O Lebre aproxima clientes e profissionais. O serviço e o pagamento são combinados entre vocês.\n- O negócio fecha quando o cliente aceita um orçamento no aplicativo.\n- Para usar o Lebre, você precisa ter 18 anos ou mais.',
  },
  privacy: {
    document: 'privacy',
    title: 'Política de Privacidade',
    version: 'demo-1',
    text: 'Esta é a demonstração do Lebre. Com a API ligada, aqui aparece o texto completo da **Política de Privacidade**.\n\n## Resumo\n\n- Usamos nome, e-mail, celular e endereço para o serviço funcionar.\n- Sua rua e seu número nunca aparecem no seu perfil.\n- Você pode excluir sua conta pelo aplicativo quando quiser.',
  },
};
const pendingConsents = (): LegalDocument[] => (['terms', 'privacy'] as const).filter((d) => acceptedLegal[d] !== DEMO_LEGAL[d].version);
const meResponse = (): Me => ({ ...me, onboarded: !!me.name && !!me.phone && addresses.length > 0, pendingConsents: pendingConsents() });

const target = (proId: string) => ({ userId: proId, user: { name: pros.find((p) => p.id === proId)!.name } });

const orders: (OrderDetail & { _count: { quotes: number } })[] = [
  {
    id: 'order-1',
    clientId: ME_ID,
    type: 'OPEN',
    status: 'NEGOTIATING',
    createdAt: hours(-5),
    expiresAt: hours(67),
    startWithinDays: 7,
    startBy: dayEnd(7),
    description: 'Trocar 4 tomadas da sala e instalar um ventilador de teto no quarto.',
    category: cat('eletrica'),
    targetProfessional: null,
    photoUrls: [demoPhotos.outlets, demoPhotos.ceiling],
    myQuote: null,
    address: { ...SAMPLE_ADDRESS },
    _count: { quotes: 2 },
  },
  {
    id: 'order-2',
    clientId: ME_ID,
    type: 'DIRECT',
    status: 'CLOSED',
    createdAt: hours(-4),
    expiresAt: null,
    startWithinDays: null,
    startBy: null,
    description: 'Vazamento embaixo da pia da cozinha.',
    category: cat('hidraulica'),
    targetProfessional: target('pro-3'),
    photoUrls: [],
    myQuote: null,
    address: { ...SAMPLE_ADDRESS },
    _count: { quotes: 1 },
  },
  {
    id: 'order-3',
    clientId: ME_ID,
    type: 'DIRECT',
    status: 'EXPIRED',
    createdAt: hours(-6),
    expiresAt: hours(-2),
    startWithinDays: null,
    startBy: null,
    deadlineMissedAt: hours(-2),
    description: 'Pintar a parede da sala (uns 12 m²) de branco gelo.',
    category: cat('pintura'),
    targetProfessional: target('pro-2'),
    photoUrls: [demoPhotos.wall],
    myQuote: null,
    address: { ...SAMPLE_ADDRESS },
    _count: { quotes: 0 },
  },
  // A direct order Marina refused with a reason: the client can open it to everyone or cancel at once.
  {
    id: 'order-4',
    clientId: ME_ID,
    type: 'DIRECT',
    status: 'EXPIRED',
    createdAt: hours(-3),
    expiresAt: null,
    startWithinDays: null,
    startBy: null,
    declinedAt: hours(-2.8),
    declineReason: 'Estou sem horário esta semana, só consigo daqui a 15 dias.',
    description: 'Montar um guarda-roupa de 6 portas e uma cômoda.',
    category: cat('montagem'),
    targetProfessional: target('pro-4'),
    photoUrls: [],
    myQuote: null,
    address: { ...SAMPLE_ADDRESS },
    _count: { quotes: 0 },
  },
];

/** The message of the quote the demo user accepted: long enough to show how it reads on the service screen. */
const JOAO_MESSAGE =
  'Olá! Pelo que você descreveu, deve ser a vedação da válvula ou o sifão. Já levo as peças e troco na hora. Se for preciso trocar o flexível também, são mais R$\u00a030. Chego em até 1 hora.';

/** As in the API: only from 5 services on. */
const keptPercent = (p: { done: number }) => (p.done >= 5 ? 96 : null);

/** On the hour, as the professional picks them. */
const inHours = (h: number) => new Date(new Date(hours(h)).setMinutes(0, 0, 0)).toISOString();

const quoteFor = (
  id: string,
  orderId: string,
  proId: string,
  cents: number,
  message: string,
  startsIn: number[],
  status: Quote['status'] = 'SENT',
): Quote => {
  const p = pros.find((x) => x.id === proId)!;
  return {
    id,
    orderId,
    professionalId: proId,
    amountCents: cents,
    message,
    starts: startsIn.map(inHours),
    status,
    createdAt: hours(-2),
    professional: {
      userId: proId,
      verifiedAt: p.verified ? hours(-500) : null,
      keptPercent: keptPercent(p),
      user: { name: p.name, photoUrl: null },
      metrics: p.rating ? { averageRating: p.rating, ratingCount: p.count } : null,
    },
  };
};

const quotes: Quote[] = [
  quoteFor('quote-1', 'order-1', 'pro-1', 35000, 'Levo o material. Qualquer um desses horários fica bom para mim.', [42, 47, 66]),
  quoteFor('quote-2', 'order-1', 'pro-4', 28000, 'Só consigo nesse dia.', [70]),
  quoteFor('quote-3', 'order-2', 'pro-3', 18000, JOAO_MESSAGE, [-2], 'ACCEPTED'),
];

/** As stored: the API works out the dates that follow from the others. `proStars`: what the professional gave, still kept. */
type DemoBooking = Omit<BookingDetail, 'answerUntil' | 'reviewUntil' | 'startCode'> & { proStars?: number };

/** The code of every demo service: the one to type as a professional too. */
const DEMO_START_CODE = '4827';

const bookings: DemoBooking[] = [
  {
    id: 'booking-1',
    orderId: 'order-2',
    clientId: ME_ID,
    professionalId: 'pro-3',
    // João finished it a moment ago: the demo user answers.
    status: 'SCHEDULED',
    scheduledStart: hours(-2),
    startedAt: hours(-1.9),
    completedByProAt: hours(-0.5),
    proStars: 5,
    notDoneAt: null,
    blamedId: null,
    confirmedByClientAt: null,
    completedAt: null,
    createdAt: hours(-2.5),
    order: { type: 'DIRECT', description: orders[1].description, category: cat('hidraulica'), address: SAMPLE_ADDRESS },
    quote: { amountCents: 18000, message: JOAO_MESSAGE, createdAt: hours(-3.5) },
    client: { id: ME_ID, name: 'Matheus', phone: '+5511999990000' },
    professional: { userId: 'pro-3', user: { name: 'João Batista', phone: '+5511988887777' } },
    reviews: [],
    conversationId: 'conv-1',
  },
  // A job the demo user does as a professional, for another client: it shows in "Trabalho" and in Pedidos > "Para mim".
  {
    id: 'booking-pro-1',
    orderId: 'work-1',
    clientId: 'client-2',
    professionalId: ME_ID,
    status: 'SCHEDULED',
    scheduledStart: inHours(26),
    startedAt: null,
    completedByProAt: null,
    notDoneAt: null,
    blamedId: null,
    confirmedByClientAt: null,
    completedAt: null,
    order: {
      type: 'OPEN',
      description: 'Trocar tomadas da cozinha e instalar uma nova para o micro-ondas.',
      category: cat('eletrica'),
      address: { ...SAMPLE_ADDRESS, text: 'Rua Harmonia, 410', neighborhood: 'Vila Madalena' },
    },
    createdAt: hours(-20),
    quote: {
      amountCents: 22000,
      message: 'Levo as tomadas novas e um disjuntor reserva.',
      createdAt: hours(-22),
    },
    client: { id: 'client-2', name: 'Ana Souza', phone: '+5511966665555' },
    professional: { userId: ME_ID, user: { name: 'Matheus', phone: '+5511999990000' } },
    reviews: [],
    conversationId: null,
  },
  // Past jobs of the demo professional, so the Agenda shows its history too.
  {
    id: 'booking-pro-2',
    orderId: 'work-2',
    clientId: 'client-3',
    professionalId: ME_ID,
    status: 'COMPLETED',
    scheduledStart: hours(-24 * 6),
    startedAt: hours(-24 * 6),
    completedByProAt: hours(-24 * 6 + 3),
    notDoneAt: null,
    blamedId: null,
    confirmedByClientAt: hours(-24 * 5),
    completedAt: hours(-24 * 5),
    createdAt: hours(-24 * 8),
    order: {
      type: 'OPEN',
      description: 'Instalar 3 luminárias de LED na cozinha.',
      category: cat('eletrica'),
      address: { ...SAMPLE_ADDRESS, text: 'Rua Augusta, 500', neighborhood: 'Consolação', complement: null },
    },
    quote: { amountCents: 15000, message: 'Instalo as três no mesmo dia.', createdAt: hours(-24 * 8.2) },
    client: { id: 'client-3', name: 'Roberto Lima', phone: '+5511955554444' },
    professional: { userId: ME_ID, user: { name: 'Matheus', phone: '+5511999990000' } },
    reviews: [],
    conversationId: null,
  },
  {
    id: 'booking-pro-3',
    orderId: 'work-3',
    clientId: 'client-4',
    professionalId: ME_ID,
    status: 'CANCELLED',
    scheduledStart: hours(-24 * 2),
    startedAt: null,
    completedByProAt: null,
    notDoneAt: null,
    blamedId: 'client-4',
    confirmedByClientAt: null,
    completedAt: null,
    cancelledById: 'client-4',
    cancelReason: 'Consegui resolver com o síndico do prédio.',
    cancelledAt: hours(-24 * 3),
    createdAt: hours(-24 * 4),
    order: {
      type: 'OPEN',
      description: 'Trocar o disjuntor geral do apartamento.',
      category: cat('eletrica'),
      address: { ...SAMPLE_ADDRESS, text: 'Rua Oscar Freire, 88', neighborhood: 'Jardins', complement: 'Apto 12' },
    },
    quote: { amountCents: 32000, message: null, createdAt: hours(-24 * 4.5) },
    client: { id: 'client-4', name: 'Beatriz Nunes', phone: '+5511944443333' },
    professional: { userId: ME_ID, user: { name: 'Matheus', phone: '+5511999990000' } },
    reviews: [],
    conversationId: null,
  },
];

bookings.push({
  // The day ended and the demo user did not type the code of Fernando.
  ...bookings.find((b) => b.id === 'booking-pro-3')!,
  id: 'booking-pro-4',
  orderId: 'work-4',
  clientId: 'client-5',
  status: 'NO_SHOW',
  scheduledStart: hours(-24 * 5),
  cancelledById: null,
  cancelReason: null,
  cancelledAt: null,
  blamedId: ME_ID,
  client: { id: 'client-5', name: 'Fernando Dias', phone: null },
});

bookings.push({
  // A service João finished before the one of today: the chat with him keeps both.
  ...bookings.find((b) => b.id === 'booking-1')!,
  id: 'booking-0',
  orderId: 'order-0',
  status: 'COMPLETED',
  scheduledStart: hours(-24 * 9),
  startedAt: hours(-24 * 9),
  completedByProAt: hours(-24 * 9 + 2),
  confirmedByClientAt: hours(-24 * 9 + 3),
  completedAt: hours(-24 * 9 + 3),
  createdAt: hours(-24 * 11),
  order: { type: 'DIRECT', description: 'Trocar a torneira da cozinha.', category: cat('hidraulica'), address: SAMPLE_ADDRESS },
  quote: { amountCents: 8000, message: null, createdAt: hours(-24 * 12) },
});

const available: AvailableOrder[] = [
  {
    id: 'avail-1',
    type: 'OPEN',
    description: 'Instalar chuveiro elétrico novo e trocar o disjuntor.',
    created_at: hours(-1),
    expires_at: hours(71),
    start_by: dayEnd(3),
    categorySlug: 'eletrica',
    category: 'Elétrica',
    neighborhood: 'Pinheiros',
    quote_count: 3,
    clientKeptPercent: 100,
    clientRating: { average: 4.7, count: 6 },
    client: { firstName: 'Fernanda', photoUrl: null },
  },
  {
    id: 'avail-2',
    type: 'DIRECT',
    description: 'Revisão da fiação de um apartamento de 2 quartos.',
    created_at: hours(-0.5),
    expires_at: hours(3.5),
    start_by: null,
    categorySlug: 'eletrica',
    category: 'Elétrica',
    neighborhood: 'Vila Madalena',
    quote_count: 0,
    clientKeptPercent: null,
    clientRating: { average: null, count: 1 },
    client: { firstName: 'Paulo', photoUrl: null },
  },
  {
    id: 'avail-3',
    type: 'OPEN',
    description: 'Trocar luminárias do escritório (6 pontos).',
    created_at: hours(-8),
    expires_at: hours(64),
    start_by: dayEnd(7),
    categorySlug: 'reformas',
    category: 'Reformas',
    neighborhood: 'Perdizes',
    quote_count: 1,
    clientKeptPercent: 71,
    clientRating: { average: 3.8, count: 4 },
    client: { firstName: 'Cláudia', photoUrl: null },
  },
];

const conversations: ConversationSummary[] = [
  {
    id: 'conv-1',
    orderId: 'order-2',
    clientId: ME_ID,
    professionalId: 'pro-3',
    lastMessageAt: hours(-1.2),
    order: { id: 'order-2', status: 'CLOSED', category: { name: 'Hidráulica' } },
    client: { name: 'Matheus' },
    professional: { user: { name: 'João Batista' } },
    messages: [],
    _count: { messages: 1 },
    activeDeal: null,
    canOrder: true,
    myDeal: null,
    standing: null,
    blocked: false,
    blockedByMe: false,
  },
  {
    id: 'conv-2',
    orderId: 'order-1',
    clientId: ME_ID,
    professionalId: 'pro-1',
    lastMessageAt: hours(-1.5),
    order: { id: 'order-1', status: 'NEGOTIATING', category: { name: 'Elétrica' } },
    client: { name: 'Matheus' },
    professional: { user: { name: 'Carlos Mendes' } },
    messages: [],
    _count: { messages: 0 },
    activeDeal: null,
    canOrder: true,
    myDeal: null,
    standing: null,
    blocked: false,
    blockedByMe: false,
  },
  // The direct order to Ana that she did not answer in time: the chat keeps the order and the expiry.
  {
    id: 'conv-3',
    orderId: 'order-3',
    clientId: ME_ID,
    professionalId: 'pro-2',
    lastMessageAt: hours(-2),
    order: { id: 'order-3', status: 'EXPIRED', category: { name: 'Pintura' } },
    client: { name: 'Matheus' },
    professional: { user: { name: 'Ana Ribeiro' } },
    messages: [],
    _count: { messages: 0 },
    activeDeal: null,
    canOrder: true,
    myDeal: null,
    standing: null,
    blocked: false,
    blockedByMe: false,
  },
  // The direct order Marina refused: the chat keeps the order and her reason.
  {
    id: 'conv-4',
    orderId: 'order-4',
    clientId: ME_ID,
    professionalId: 'pro-4',
    lastMessageAt: hours(-2.8),
    order: { id: 'order-4', status: 'EXPIRED', category: { name: 'Montagem' } },
    client: { name: 'Matheus' },
    professional: { user: { name: 'Marina Costa' } },
    messages: [],
    _count: { messages: 1 },
    activeDeal: null,
    canOrder: true,
    myDeal: null,
    standing: null,
    blocked: false,
    blockedByMe: false,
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
    id: id('conv'),
    orderId: o?.id ?? null,
    clientId: ME_ID,
    professionalId: proId,
    lastMessageAt: new Date().toISOString(),
    order: o ? { id: o.id, status: o.status, category: { name: o.category.name } } : null,
    client: { name: me.name },
    professional: { user: { name: p.name } },
    messages: [],
    _count: { messages: 0 },
    activeDeal: null,
    canOrder: true,
    myDeal: null,
    standing: null,
    blocked: false,
    blockedByMe: false,
  };
  conversations.unshift(conv);
  return conv.id;
}

/** Order or service still running with this professional (same rule as the API). */
function activeDeal(proId: string): ConversationSummary['activeDeal'] {
  const b = bookings.find((x) => x.professionalId === proId && x.status === 'SCHEDULED');
  if (b) return { orderId: b.orderId, bookingId: b.id };
  const o = orders.find(
    (x) => x.type === 'DIRECT' && x.targetProfessional?.userId === proId && (x.status === 'OPEN' || x.status === 'NEGOTIATING'),
  );
  return o ? { orderId: o.id, bookingId: null } : null;
}

/** Where things stand with this professional (same rule as the API). */
function standing(proId: string): ConversationSummary['standing'] {
  const next = bookings
    .filter((x) => x.professionalId === proId && x.clientId === ME_ID && x.status === 'SCHEDULED')
    .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart))[0];
  if (next)
    return {
      kind: 'SERVICE',
      scheduledStart: next.scheduledStart,
      startedAt: next.startedAt,
      completedByProAt: next.completedByProAt,
    };
  const looking = orders.filter((o) => o.status === 'OPEN' || o.status === 'NEGOTIATING');
  const quote = quotes.find((x) => x.professionalId === proId && x.status === 'SENT' && looking.some((o) => o.id === x.orderId));
  if (quote) return { kind: 'QUOTE', amountCents: quote.amountCents };
  if (looking.some((o) => o.targetProfessional?.userId === proId)) return { kind: 'ORDER' };
  const done = bookings.some((x) => x.professionalId === proId && x.clientId === ME_ID && x.status === 'COMPLETED');
  return done ? { kind: 'DONE' } : null;
}

/** Adds a message and moves the conversation to the top, as the API orders by last message. */
function pushMessage(
  convId: string,
  msg: Omit<Message, 'id' | 'conversationId' | 'readAt' | 'createdAt' | 'photoPath' | 'bookingId'> & {
    photoPath?: string | null;
    bookingId?: string | null;
  },
): Message {
  const full: Message = {
    id: id('m'),
    conversationId: convId,
    photoPath: null,
    bookingId: null,
    readAt: null,
    createdAt: new Date().toISOString(),
    ...msg,
  };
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
    {
      id: 'm0',
      conversationId: 'conv-1',
      authorId: ME_ID,
      text: 'Pedido de hidráulica',
      photoPath: null,
      orderId: 'order-2',
      bookingId: null,
      readAt: hours(-4),
      createdAt: hours(-4),
    },
    {
      id: 'm0b',
      conversationId: 'conv-1',
      authorId: 'pro-3',
      text: 'João enviou um orçamento de R$ 180,00.',
      event: 'QUOTE_SENT',
      photoPath: null,
      orderId: 'order-2',
      bookingId: null,
      readAt: hours(-3.5),
      createdAt: hours(-3.5),
    },
    {
      id: 'm1',
      conversationId: 'conv-1',
      authorId: ME_ID,
      text: 'Oi João! O vazamento é embaixo da pia.',
      photoPath: null,
      orderId: null,
      bookingId: null,
      readAt: hours(-3),
      createdAt: hours(-3),
    },
    {
      id: 'm1b',
      conversationId: 'conv-1',
      authorId: ME_ID,
      text: 'Orçamento de R$ 180,00 aceito',
      photoPath: null,
      orderId: 'order-2',
      bookingId: 'booking-1',
      readAt: hours(-2.5),
      createdAt: hours(-2.5),
    },
    {
      id: 'm2',
      conversationId: 'conv-1',
      authorId: 'pro-3',
      text: 'Já estou a caminho, chego em uns 20 minutos.',
      photoPath: null,
      orderId: null,
      bookingId: null,
      readAt: null,
      createdAt: hours(-1.2),
    },
  ],
  'conv-3': [
    {
      id: 'm4',
      conversationId: 'conv-3',
      authorId: ME_ID,
      text: 'Pedido de pintura',
      photoPath: null,
      orderId: 'order-3',
      bookingId: null,
      readAt: hours(-6),
      createdAt: hours(-6),
    },
    {
      id: 'm5',
      conversationId: 'conv-3',
      authorId: ME_ID,
      text: 'O prazo acabou sem resposta de Ana.',
      event: 'ORDER_EXPIRED',
      photoPath: null,
      orderId: 'order-3',
      bookingId: null,
      readAt: hours(-2),
      createdAt: hours(-2),
    },
  ],
  'conv-4': [
    {
      id: 'm6',
      conversationId: 'conv-4',
      authorId: ME_ID,
      text: 'Pedido de montagem',
      photoPath: null,
      orderId: 'order-4',
      bookingId: null,
      readAt: hours(-3),
      createdAt: hours(-3),
    },
    {
      id: 'm7',
      conversationId: 'conv-4',
      authorId: 'pro-4',
      text: 'Marina recusou o pedido. Motivo: Estou sem horário esta semana, só consigo daqui a 15 dias.',
      event: 'ORDER_DECLINED',
      photoPath: null,
      orderId: 'order-4',
      bookingId: null,
      readAt: null,
      createdAt: hours(-2.8),
    },
  ],
  'conv-2': [
    {
      id: 'm3',
      conversationId: 'conv-2',
      authorId: 'pro-1',
      text: 'Oi! As tomadas são de 10A ou 20A?',
      photoPath: null,
      orderId: null,
      bookingId: null,
      readAt: hours(-1),
      createdAt: hours(-1.5),
    },
  ],
};

const subscription: Subscription = {
  id: 'sub-1',
  plan: 'STANDARD',
  status: 'TRIAL',
  trialEndsAt: '2027-04-01T03:00:00.000Z',
  nextChargeAt: null,
  chargeOnHold: false,
  overdueSince: null,
  accessUntil: null,
  price: 25,
  plans: ['STANDARD'],
  methods: [],
  billingMethod: null,
  pix: null,
  card: null,
  cpfOnFile: false,
  store: {
    accountToken: 'sub-1',
    products: { MONTHLY: 'lebre_pro_monthly', THIRTY_DAYS: 'lebre_pro_30_days' },
    available: { ios: true, android: true },
    canBuy: { MONTHLY: false, THIRTY_DAYS: false },
    buyAgainAt: null,
    pending: false,
    current: null,
  },
  payments: [],
};

/** As the API: nothing is sold during the free period, nor while many paid days are left. */
function demoSubscription(): Subscription {
  const over = new Date(subscription.trialEndsAt).getTime() <= Date.now();
  const canBuy = over && !subscription.store.current;
  return { ...subscription, pix: demoPix(), store: { ...subscription.store, canBuy: { MONTHLY: canBuy, THIRTY_DAYS: canBuy } } };
}

/** A QR code that says it is a demo: no bank can pay it. */
const DEMO_QR =
  'iVBORw0KGgoAAAANSUhEUgAAAJYAAACWAQAAAAAUekxPAAAA50lEQVR4nOWWMU5EMQxEX3CkLYPEATiKc/T8GznlSl4NxYddBKLEBbhy3EzsPHnSxNe4PX0rwV+poQCwABwAz6K7uCSGciyTFHUzaG3CcQnYrf+Sxo81Z8/f1vgU/Z7dXqPX6go65AsMsYt5dotKntEZgb1nKtINEjctCzdJUdNvB+8c57ZMjjmiZE8iySSGTMsCRtWctRjrXFamVcdVAG5SgoUX9vvgGbBCnoE7z3X9hp9oJTCURboffrTnRcrdLIr96GDPPlTtg2Ndn0m4tlnlCy7JwnMsBVXv+/CjPM9Fuu2f/WPfAJgSpfK5IZ3iAAAAAElFTkSuQmCC';

/** As the API: the code comes out 5 days before the due date. */
function demoPix(): PixDue | null {
  if (subscription.billingMethod !== 'PIX' || !subscription.nextChargeAt) return null;
  const due = new Date(subscription.nextChargeAt).getTime();
  const opensAt = due - 5 * 86_400_000;
  return {
    dueDate: subscription.nextChargeAt,
    opensAt: new Date(opensAt).toISOString(),
    open: Date.now() >= opensAt - 12 * 3_600_000,
    overdue: Date.now() > due + 12 * 3_600_000,
  };
}

const summaries = (): OrderSummary[] =>
  orders.map((o) => ({
    id: o.id,
    type: o.type,
    status: o.status,
    description: o.description,
    createdAt: o.createdAt,
    expiresAt: o.expiresAt,
    declinedAt: o.declinedAt ?? null,
    deadlineMissedAt: o.deadlineMissedAt ?? null,
    category: { name: o.category.name, slug: o.category.slug },
    targetProfessional: o.targetProfessional,
    _count: { quotes: quotes.filter((q) => q.orderId === o.id && (q.status === 'SENT' || q.status === 'PAUSED')).length },
  }));

const bookingSummary = (b: DemoBooking): BookingSummary => ({
  id: b.id,
  orderId: b.orderId,
  clientId: b.clientId,
  status: b.status,
  scheduledStart: b.scheduledStart,
  startedAt: b.startedAt,
  createdAt: b.createdAt,
  completedByProAt: b.completedByProAt,
  notDoneAt: b.notDoneAt,
  completedAt: b.completedAt,
  cancelledById: b.cancelledById ?? null,
  cancelledAt: b.cancelledAt ?? null,
  client: { name: b.client.name, deletedAt: b.client.deletedAt ?? null },
  professional: { user: { name: b.professional.user.name, deletedAt: b.professional.user.deletedAt ?? null } },
  order: {
    description: b.order.description,
    category: { name: b.order.category.name, slug: b.order.category.slug },
    address: { neighborhood: b.order.address.neighborhood },
  },
  quote: { amountCents: b.quote.amountCents },
});

/** The demo user as a professional: what they serve, their "Sobre" and where they work. */
let myCategories = ['eletrica', 'reformas'];
const myPro = {
  description: 'Eletricista há 8 anos. Instalações, troca de quadro e pequenos reparos.',
  cityId: 3138401,
  city: 'Leopoldina',
  state: 'MG',
};
const myProfessional = () => ({
  ...myPro,
  status: me.professional?.status ?? 'AVAILABLE',
  verifiedAt: me.professional?.verifiedAt ?? null,
  createdAt: hours(-24 * 400),
  categories: myCategories.map((s) => ({ category: cat(s) })),
  metrics: { averageRating: 4.8, ratingCount: 2 },
  workPhotos: [...myWork],
  completedBookings: 14,
  keptPercent: 93,
});
const myReviews = [
  {
    stars: 5,
    comment: 'Resolveu o curto na cozinha em meia hora. Muito educado.',
    about: 'PROFESSIONAL' as const,
    createdAt: hours(-50),
    services: 3,
    author: { id: 'demo-client-4', name: 'Juliana R.', photoUrl: null, isProfessional: false },
  },
  {
    stars: 4,
    comment: 'Bom serviço, chegou no horário.',
    about: 'PROFESSIONAL' as const,
    createdAt: hours(-300),
    services: 1,
    author: { id: 'demo-client-5', name: 'Marcos P.', photoUrl: null, isProfessional: false },
  },
];
/** Stars professionals gave the demo user as a client: below 3 the app shows "Novo no Lebre". */
const myClientStars: number[] = [5];
/** Stars professionals gave the demo user, kept until they answer that the service is finished. */
const keptAboutMe = () => bookings.filter((b) => b.clientId === ME_ID && b.status === 'SCHEDULED' && b.proStars).length;

const daysAfter = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();
/** As in the API: 3 days for the client to answer a finished service, 7 days to review once it is completed. */
const answerUntil = (b: DemoBooking) => (b.status === 'SCHEDULED' && b.completedByProAt ? daysAfter(b.completedByProAt, 3) : null);
const reviewUntil = (b: DemoBooking) =>
  b.status === 'COMPLETED' && b.completedAt ? daysAfter(b.completedAt, REVIEW_WINDOW_DAYS) : answerUntil(b);
const reviewWindowOpen = (b: DemoBooking) => {
  const until = reviewUntil(b);
  return !!until && Date.now() < new Date(until).getTime();
};

/** The client's word ends the service, and shows the stars the professional gave. */
function completeDemo(b: DemoBooking) {
  const t = new Date().toISOString();
  Object.assign(b, { status: 'COMPLETED', confirmedByClientAt: t, completedAt: t });
  if (b.proStars) b.reviews.push({ authorId: b.professionalId, stars: b.proStars, comment: null });
  const order = orders.find((o) => o.id === b.orderId);
  if (order) order.status = 'COMPLETED';
}

/** Demo professionals as clients: the same few ratings for all of them. */
const proAsClient = { stars: [5, 4, 5], done: 3 };
const ratingOf = (stars: number[]) => ({
  average: stars.length >= CLIENT_RATING_MIN_REVIEWS ? stars.reduce((a, x) => a + x, 0) / stars.length : null,
  count: stars.length,
});

/** Clients who wrote the sample reviews, for their public profile. */
const demoClients: Record<string, { name: string; city: string; stars: number[]; done: number }> = {
  'demo-client-1': { name: 'Fernanda L.', city: 'Leopoldina', stars: [5, 5, 4, 5], done: 6 },
  'demo-client-3': { name: 'Paula S.', city: 'Juiz de Fora', stars: [5, 4, 5], done: 3 },
  'demo-client-4': { name: 'Juliana R.', city: 'Leopoldina', stars: [5], done: 1 },
  'demo-client-5': { name: 'Marcos P.', city: 'Juiz de Fora', stars: [4, 4, 5, 5, 4], done: 7 },
};

function publicProfile(id: string): PublicUserProfile {
  const pro = pros.find((p) => p.id === id);
  const c =
    demoClients[id] ??
    (id === ME_ID
      ? { name: me.name ?? '', city: addresses[0]?.city ?? '', stars: [], done: 2 }
      : pro && { name: pro.name, city: pro.city, ...proAsClient });
  if (!c) throw new ApiError(404, 'Usuário não encontrado.');
  return {
    id,
    name: c.name,
    photoUrl: null,
    city: c.city,
    state: 'MG',
    createdAt: hours(-24 * 200),
    asClient: ratingOf(c.stars),
    completedAsClient: c.done,
    clientKeptPercent: c.done >= 5 ? 100 : null,
    isProfessional: !!pro,
    blockedByMe: blocked.has(id),
  };
}

/** People the demo user blocked from a profile menu, with when. */
const blocked = new Map<string, string>();

/** Reports the demo user made, newest first. */
const myReports: MyReport[] = [];

const nameOf = (userId: string) => demoClients[userId]?.name ?? pros.find((p) => p.id === userId)?.name ?? null;

function block(userId: string) {
  if (!demoClients[userId] && !pros.some((p) => p.id === userId)) throw new ApiError(404, 'Usuário não encontrado.');
  blocked.set(userId, new Date().toISOString());
  favorites.delete(userId);
  return { blocked: true, bookedServices: 0 };
}

const notifications: AppNotification[] = [
  ['booking.started', 'Serviço em andamento', 'Guilherme digitou o código e começou', -2, { bookingId: 'booking-1' }],
  ['quote.created', 'Novo orçamento', 'Ana Ribeiro enviou um orçamento de R$ 120', -3, { orderId: orders[0].id }],
  ['booking.reminder', 'Serviço amanhã', 'Lembrete: o serviço combinado é amanhã', -26, { bookingId: 'booking-1' }],
  ['review.received', 'Você recebeu uma avaliação', 'Paula te deu 5 estrelas', -50, { bookingId: 'booking-pro-1' }],
].map(([type, title, body, age, ids], i) => ({
  id: `notification-${i}`,
  title: title as string,
  body: body as string,
  data: { type: type as string, ...(ids as object) },
  createdAt: hours(age as number),
  unread: i < 2,
}));

/** Professionals saved with the heart, oldest first. */
const favorites = new Set<string>();

function profile(id: string): ProfessionalProfile {
  const p = pros.find((x) => x.id === id);
  if (!p) throw new Error('Profissional não encontrado.');
  return {
    userId: p.id,
    name: p.name,
    photoUrl: null,
    description: p.description,
    city: p.city,
    state: 'MG',
    status: p.busy ? 'BUSY' : 'AVAILABLE',
    verifiedAt: p.verified ? hours(-500) : null,
    createdAt: hours(p.count ? -24 * 400 : -24 * 10),
    categories: p.slugs.map((s) => ({ category: cat(s) })),
    metrics: p.rating ? { averageRating: p.rating, ratingCount: p.count } : null,
    workPhotos: demoWork[p.id] ?? [],
    reviews: p.count
      ? [
          {
            stars: 5,
            comment: 'Pontual, educado e resolveu tudo rápido. Recomendo!',
            createdAt: hours(-72),
            services: 4,
            author: { id: 'demo-client-1', name: 'Fernanda L.', photoUrl: null, isProfessional: false },
          },
          {
            stars: 5,
            comment: 'Explicou o problema e cobrou o combinado.',
            createdAt: hours(-240),
            services: 1,
            author: { id: 'pro-2', name: 'Ana Ribeiro', photoUrl: null, isProfessional: true },
          },
          {
            stars: 4,
            comment: 'Ótimo serviço, só atrasou um pouco.',
            createdAt: hours(-600),
            services: 2,
            author: { id: 'demo-client-3', name: 'Paula S.', photoUrl: null, isProfessional: false },
          },
        ]
      : [],
    completedBookings: p.done,
    keptPercent: keptPercent(p),
    clientKeptPercent: null,
    asClient: ratingOf(proAsClient.stars),
    blockedByMe: blocked.has(p.id),
  };
}

/** Orders the demo professional already sent a quote for, and the quotes themselves. */
const quotedByMe = new Set<string>(['avail-1']);
/** Direct orders the demo user refused as a professional, with the reason. */
const declinedByMe = new Map<string, { reason: string; at: string }>();
const myQuotes: MyQuote[] = [
  {
    id: 'my-quote-1',
    orderId: 'avail-1',
    amountCents: 26000,
    message: 'Instalo hoje à tarde.',
    starts: [inHours(6), inHours(28)],
    status: 'SENT',
    createdAt: hours(-0.5),
    order: {
      id: 'avail-1',
      type: 'OPEN',
      status: 'OPEN',
      description: available[0].description,
      category: { name: 'Elétrica', slug: 'eletrica' },
      client: { name: available[0].client.firstName },
    },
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

async function viaCep(digits: string): Promise<(CepAddress & { ibge?: string }) | null> {
  const json = await fetch(`https://viacep.com.br/ws/${digits}/json/`)
    .then((r) => r.json())
    .catch(() => ({ erro: true }));
  if (json.erro) return null;
  return {
    zipCode: json.cep,
    street: json.logradouro || null,
    neighborhood: json.bairro || null,
    city: json.localidade,
    state: json.uf,
    ibge: json.ibge,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each route types its own body
type Handler = (match: RegExpMatchArray, body: any, query: Record<string, unknown>) => unknown;
const routes: [string, RegExp, Handler][] = [
  ['GET', /^\/users\/me$/, meResponse],
  ['GET', /^\/legal\/(terms|privacy)$/, (m) => DEMO_LEGAL[m[1] as LegalDocument]],
  [
    'POST',
    /^\/users\/me\/consents$/,
    async (_m, b: { document: LegalDocument; version: string }) => {
      // As in the API: only the current version.
      if (DEMO_LEGAL[b.document]?.version !== b.version) throw new ApiError(409, 'This is not the current version of the document');
      acceptedLegal[b.document] = b.version;
      await saveAccount();
      return { document: b.document, version: b.version, createdAt: new Date().toISOString() };
    },
  ],
  [
    'PATCH',
    /^\/users\/me$/,
    async (_m, { photoPath: _path, demoPhotoUri, ...b }) => {
      if (b.phone === DEMO_TAKEN_PHONE) {
        throw new ApiError(
          409,
          'Este celular já está em outra conta do Lebre. Confira o número. Se ele é seu, escreva para lebre.support@gmail.com.',
          'phone_in_use',
        );
      }
      // As in the API, another number is no longer the one confirmed by SMS.
      if (b.phone && b.phone !== me.phone) me.phoneVerifiedAt = null;
      Object.assign(me, b, demoPhotoUri ? { photoUrl: demoPhotoUri } : {});
      await saveAccount();
      return me;
    },
  ],
  [
    'DELETE',
    /^\/users\/me$/,
    async () => {
      // As in the API: the account is gone and the same e-mail starts a new one.
      Object.assign(me, { name: null, email: null, phone: null, phoneVerifiedAt: null, photoUrl: null, professional: null });
      addresses.splice(0, addresses.length);
      acceptedLegal = {};
      await AsyncStorage.removeItem(DEMO_ACCOUNT_KEY).catch(() => {});
      return null;
    },
  ],
  ['POST', /^\/users\/me\/notices\/[^/]+\/seen$/, () => null],
  [
    'POST',
    /^\/users\/me\/phone\/confirm$/,
    async () => {
      me.phoneVerifiedAt = new Date().toISOString();
      await saveAccount();
      return meResponse();
    },
  ],
  [
    'POST',
    /^\/professionals\/me\/cpf\/check$/,
    (_m, b) => {
      if (String(b.cpf).replace(/\D/g, '').length !== 11) throw new ApiError(400, 'Invalid CPF', 'invalid_cpf');
      return { valid: true };
    },
  ],
  [
    'POST',
    /^\/professionals\/me\/verification\/upload-urls$/,
    () => {
      const folder = `demo/verifications/${id('v')}`;
      const file = (name: string) => ({ path: `${folder}/${name}.jpg`, uploadUrl: '' });
      return { documentFront: file('document-front'), documentBack: file('document-back'), selfie: file('selfie') };
    },
  ],
  [
    'POST',
    /^\/professionals\/me\/verification$/,
    async () => {
      const pro = me.professional;
      if (!pro) throw new ApiError(403, 'Forbidden');
      pro.verification = { status: 'PENDING', reason: null, createdAt: new Date().toISOString() };
      await saveAccount();
      // The demo has no admin: the documents are approved a few seconds later (pull to refresh to see it).
      setTimeout(() => {
        Object.assign(pro, { verifiedAt: new Date().toISOString(), working: pro.subscriptionActive });
        pro.verification = { status: 'APPROVED', reason: null, createdAt: pro.verification?.createdAt ?? new Date().toISOString() };
        void saveAccount();
      }, 5000);
      return { id: id('verification'), ...pro.verification };
    },
  ],
  ['POST', /^\/users\/me\/photo\/upload-url$/, () => ({ path: `demo/${id('photo')}.jpg`, uploadUrl: '' })],
  ['POST', /^\/users\/me\/report-photos\/upload-url$/, () => ({ path: `demo/${id('photo')}.jpg`, uploadUrl: '' })],
  ['GET', /^\/users\/me\/addresses$/, () => addresses],
  [
    'DELETE',
    /^\/users\/me\/addresses\/([^/]+)$/,
    async (m) => {
      if (addresses.length === 1) throw new ApiError(409, 'Você precisa de pelo menos um endereço.');
      const [removed] = addresses.splice(
        addresses.findIndex((a) => a.id === m[1]),
        1,
      );
      // As in the API: the oldest remaining address becomes the main one.
      if (removed?.isDefault && addresses[0]) addresses[0].isDefault = true;
      await saveAccount();
      return null;
    },
  ],
  [
    'PATCH',
    /^\/users\/me\/addresses\/([^/]+)\/default$/,
    async (m) => {
      for (const a of addresses) a.isDefault = a.id === m[1];
      await saveAccount();
      return addresses.find((a) => a.id === m[1]);
    },
  ],
  // The sample reviews are about professional work: a new account that is only a client has none yet.
  ['GET', /^\/users\/([^/]+)\/profile$/, (m) => publicProfile(m[1])],
  [
    'GET',
    /^\/users\/me\/blocks$/,
    () =>
      [...blocked].reverse().map(([uid, at]) => ({
        id: uid,
        name: nameOf(uid),
        photoUrl: null,
        deletedAt: null,
        blockedAt: at,
      })),
  ],
  ['PUT', /^\/users\/([^/]+)\/block$/, (m) => block(m[1])],
  [
    'DELETE',
    /^\/users\/([^/]+)\/block$/,
    (m) => {
      blocked.delete(m[1]);
      return { blocked: false };
    },
  ],
  ['GET', /^\/feedback\/me$/, () => ({ nextAt: feedbackNextAt })],
  [
    'POST',
    /^\/feedback$/,
    () => {
      feedbackNextAt = new Date(Date.now() + 24 * 3600_000).toISOString();
      return { sent: true };
    },
  ],
  ['GET', /^\/users\/me\/reports$/, () => myReports],
  [
    'POST',
    /^\/users\/me\/reports\/([^/]+)\/additions$/,
    (m, b) => {
      const report = myReports.find((r) => r.id === m[1]);
      if (!report) throw new ApiError(404, 'Report not found');
      if (report.status !== 'OPEN') throw new ApiError(409, 'Esta denúncia já foi analisada.', 'report_closed');
      const photoCount = b.photoPaths?.length ?? 0;
      report.photoCount += photoCount;
      report.additions.push({ id: id('addition'), details: b.details ?? null, photoCount, createdAt: new Date().toISOString() });
      return { added: true };
    },
  ],
  [
    'POST',
    /^\/users\/([^/]+)\/reports$/,
    (m, b) => {
      // As in the API: one open report at a time against the same person.
      if (myReports.some((r) => r.target.id === m[1] && r.status === 'OPEN'))
        throw new ApiError(409, 'Você já denunciou esta pessoa, e estamos analisando.', 'report_open');
      myReports.unshift({
        id: id('report'),
        reason: b.reason,
        details: b.details ?? null,
        photoCount: b.photoPaths?.length ?? 0,
        status: 'OPEN',
        createdAt: new Date().toISOString(),
        target: { id: m[1], name: nameOf(m[1]), photoUrl: null, deletedAt: null },
        additions: [],
      });
      return b.block ? block(m[1]) : { blocked: false, bookedServices: 0 };
    },
  ],
  [
    'GET',
    /^\/users\/me\/reviews$/,
    () => {
      const asClient = {
        average: myClientStars.length >= CLIENT_RATING_MIN_REVIEWS ? myClientStars.reduce((a, x) => a + x, 0) / myClientStars.length : null,
        count: myClientStars.length,
      };
      return me.professional
        ? { average: 4.8, count: myReviews.length, reviews: myReviews, asClient, clientKeptPercent: 100, waiting: keptAboutMe() }
        : {
            average: null,
            count: 0,
            reviews: myClientStars.map((stars) => ({
              stars,
              comment: null,
              about: 'CLIENT' as const,
              createdAt: hours(-72),
              services: 1,
              author: { id: 'pro-3', name: 'João Batista', photoUrl: null, isProfessional: true },
            })),
            asClient,
            clientKeptPercent: null,
            waiting: keptAboutMe(),
          };
    },
  ],
  // The demo has no street search: the user types the CEP.
  [
    'GET',
    /^\/users\/me\/addresses\/cep$/,
    () => {
      throw new ApiError(404, 'CEP não encontrado.');
    },
  ],
  [
    'GET',
    /^\/users\/me\/addresses\/cep\/(\d{8})$/,
    async (m) => {
      const found = demoCeps[m[1]] ?? (await viaCep(m[1]));
      if (!found) throw new ApiError(404, 'CEP não encontrado.');
      return found;
    },
  ],
  [
    'POST',
    /^\/users\/me\/addresses$/,
    async (_m, b) => {
      // As in the API: street, neighborhood and city come from the CEP.
      const digits = String(b.zipCode).replace(/\D/g, '');
      const cep = demoCeps[digits] ?? (await viaCep(digits));
      if (!cep) throw new ApiError(400, 'CEP não encontrado.');
      const a: Address = {
        id: id('addr'),
        label: (b.label as string | undefined) ?? null,
        zipCode: cep.zipCode,
        city: cep.city,
        state: cep.state,
        cityId: demoCityId(cep),
        text: `${cep.street ?? b.street}, ${b.number}`,
        neighborhood: cep.neighborhood ?? (b.neighborhood as string),
        complement: (b.complement as string | undefined) ?? null,
        latitude: b.latitude as number,
        longitude: b.longitude as number,
        isDefault: !addresses.some((x) => x.isDefault),
      };
      addresses.push(a);
      await saveAccount();
      return a;
    },
  ],
  ['POST', /^\/users\/me\/devices$/, () => ({})],
  ['GET', /^\/categories$/, () => categories],
  [
    'GET',
    /^\/cities$/,
    (_m, _b, q) => {
      // As in the API: the start of the name first, then names that contain it; "Bom Jesus, RS" narrows the state.
      const words = foldName(String(q.q ?? '')).split(' ');
      const uf = words.length > 1 && words[words.length - 1].length === 2 ? words.pop()!.toUpperCase() : undefined;
      const term = words.join(' ');
      return DEMO_CITIES.filter((c) => (!uf || c.state === uf) && foldName(c.name).includes(term)).sort(
        (a, b) => Number(foldName(b.name).startsWith(term)) - Number(foldName(a.name).startsWith(term)) || a.name.localeCompare(b.name),
      );
    },
  ],
  [
    'GET',
    /^\/professionals$/,
    (_m, _b, q) => {
      const slug = categories.find((c) => c.id === q.categoryId)?.slug;
      // A stand-in for the API ranking. The demo professionals show for any city, so the demo works wherever the user lives.
      return [...pros]
        .filter((p) => (!slug || p.slugs.includes(slug)) && !blocked.has(p.id))
        .sort((a, b) => a.km - b.km)
        .map<ProfessionalSearchResult>((p) => ({
          id: p.id,
          name: p.name,
          photoUrl: null,
          description: p.description,
          rating: p.rating,
          ratingCount: p.count,
        }));
    },
  ],
  [
    'GET',
    /^\/professionals\/search$/,
    (_m, _b, q) => {
      // Same rules as the API at launch: name contains the text (accents and case aside), any city, verified or not, no blocks.
      const fold = (t: string) =>
        t
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
      const term = fold(String(q.q ?? '').trim());
      return pros
        .filter((p) => !blocked.has(p.id) && fold(p.name).includes(term))
        .sort((a, b) => Number(fold(b.name).startsWith(term)) - Number(fold(a.name).startsWith(term)) || (b.rating ?? 0) - (a.rating ?? 0))
        .slice(0, 20)
        .map<ProfessionalNameResult>((p) => ({
          id: p.id,
          name: p.name,
          photoUrl: null,
          description: p.description,
          rating: p.rating,
          ratingCount: p.count,
          city: p.city,
          state: 'MG',
          categories: categories.filter((c) => p.slugs.includes(c.slug)).map(({ id, name, slug }) => ({ id, name, slug })),
        }));
    },
  ],
  [
    'POST',
    /^\/professionals$/,
    async (_m, b) => {
      // The city served, picked on "Trabalhar no Lebre" (the API refuses an unknown one).
      const city = demoCity(b.cityId);
      if (!city) throw new ApiError(400, 'Cidade desconhecida.');
      Object.assign(myPro, { cityId: city.id, city: city.name, state: city.state });
      me.professional = newDemoProfessional();
      await saveAccount();
      return me.professional;
    },
  ],
  [
    'GET',
    /^\/professionals\/favorites$/,
    () =>
      [...favorites]
        .reverse()
        .map((fid) => pros.find((p) => p.id === fid)!)
        .map((p) => ({ id: p.id, name: p.name, photoUrl: null, description: p.description, rating: p.rating, ratingCount: p.count })),
  ],
  [
    'PUT',
    /^\/professionals\/([^/]+)\/favorite$/,
    (m) => {
      profile(m[1]);
      favorites.delete(m[1]);
      favorites.add(m[1]);
      return { favorite: true };
    },
  ],
  [
    'DELETE',
    /^\/professionals\/([^/]+)\/favorite$/,
    (m) => {
      favorites.delete(m[1]);
      return { favorite: false };
    },
  ],
  ['GET', /^\/professionals\/me$/, () => myProfessional()],
  ['POST', /^\/professionals\/me\/work-photos\/upload-url$/, () => ({ path: 'demo/work.jpg', uploadUrl: 'demo://upload' })],
  [
    'POST',
    /^\/professionals\/me\/work-photos$/,
    (_m, b) => {
      const added = { id: `my-work-${++workCount}`, caption: b.caption ?? null, thumbUrl: b.demoPhotoUri, url: b.demoPhotoUri };
      myWork.push(added);
      return added;
    },
  ],
  [
    'PATCH',
    /^\/professionals\/me\/work-photos\/([^/]+)$/,
    (m, b) => {
      const i = myWork.findIndex((w) => w.id === m[1]);
      return (myWork[i] = { ...myWork[i], caption: b.caption || null });
    },
  ],
  [
    'DELETE',
    /^\/professionals\/me\/work-photos\/([^/]+)$/,
    (m) => {
      myWork.splice(0, myWork.length, ...myWork.filter((w) => w.id !== m[1]));
      return { deleted: true };
    },
  ],
  [
    'PATCH',
    /^\/professionals\/me$/,
    (_m, b) => {
      const { cityId, ...rest } = b as { cityId?: number; description?: string };
      const city = demoCity(cityId);
      if (cityId !== undefined && !city) throw new ApiError(400, 'Cidade desconhecida.');
      Object.assign(myPro, rest, city && { cityId: city.id, city: city.name, state: city.state });
      return myProfessional();
    },
  ],
  [
    'PUT',
    /^\/professionals\/me\/categories$/,
    (_m, b) => {
      myCategories = categories.filter((c) => b.categoryIds.includes(c.id)).map((c) => c.slug);
      return myProfessional();
    },
  ],
  ['GET', /^\/professionals\/([^/]+)$/, (m) => profile(m[1])],
  ['GET', /^\/orders$/, () => summaries()],
  // Orders I already quoted leave the list, as in the API: one quote per professional per order.
  ['GET', /^\/orders\/nearby-count$/, () => ({ count: 4, days: 7 })],
  ['GET', /^\/orders\/available$/, () => available.filter((a) => !quotedByMe.has(a.id) && !declinedByMe.has(a.id))],
  ['POST', /^\/orders\/photos\/upload-url$/, () => ({ path: `demo/${id('photo')}.jpg`, uploadUrl: '' })],
  [
    'POST',
    /^\/orders$/,
    (_m, b) => {
      const category = categories.find((c) => c.id === b.categoryId) ?? categories[0];
      const pro = b.type === 'DIRECT' ? pros.find((p) => p.id === b.targetProfessionalId) : undefined;
      if (b.type === 'DIRECT' && (!pro || !pro.slugs.includes(category.slug)))
        throw new Error('Este profissional não atende essa categoria.');
      if (pro && activeDeal(pro.id)) throw new Error('Você já tem um pedido ativo com este profissional.');
      const address = addresses.find((a) => a.id === b.addressId) ?? SAMPLE_ADDRESS;
      const order = {
        id: id('order'),
        clientId: ME_ID,
        type: b.type,
        status: 'OPEN' as const,
        createdAt: new Date().toISOString(),
        expiresAt: hours(b.type === 'DIRECT' ? 4 : 72),
        startWithinDays: b.startWithinDays ?? null,
        startBy: b.startWithinDays ? dayEnd(b.startWithinDays) : null,
        description: b.description,
        category,
        targetProfessional: pro ? target(pro.id) : null,
        photoUrls: (b.demoPhotoUris as string[] | undefined) ?? [],
        myQuote: null,
        address: { ...address },
        _count: { quotes: 0 },
      };
      orders.unshift(order);
      // Like the API: a direct order is also posted as a card in the chat with the professional.
      if (pro)
        pushMessage(conversationFor(pro.id, order.id), {
          authorId: ME_ID,
          orderId: order.id,
          text: `Pedido de ${category.name.toLowerCase()}`,
        });
      return order;
    },
  ],
  [
    'GET',
    /^\/orders\/([^/]+)$/,
    (m) => {
      const o = orders.find((x) => x.id === m[1]);
      if (o) return o;
      const a = available.find((x) => x.id === m[1]);
      if (!a) throw new Error('Pedido não encontrado.');
      const declined = declinedByMe.get(a.id);
      return {
        id: a.id,
        clientId: 'other',
        type: a.type,
        status: declined ? 'EXPIRED' : 'OPEN',
        declinedAt: declined?.at ?? null,
        declineReason: declined?.reason ?? null,
        createdAt: a.created_at,
        expiresAt: declined ? null : a.expires_at,
        startWithinDays: null,
        startBy: a.start_by,
        description: a.description,
        category: categories.find((c) => c.name === a.category)!,
        targetProfessional: a.type === 'DIRECT' ? { userId: ME_ID, user: { name: me.name } } : null,
        photoUrls: [],
        myQuote: myQuotes.find((q) => q.orderId === a.id) ?? null,
        clientKeptPercent: a.clientKeptPercent,
        clientRating: a.clientRating,
        client: a.client,
        address: { neighborhood: a.neighborhood, city: 'São Paulo' },
      } satisfies OrderDetail;
    },
  ],
  [
    'POST',
    /^\/orders\/([^/]+)\/cancel$/,
    (m, b) => {
      const o = orders.find((x) => x.id === m[1])!;
      const cancelReason = (b?.reason as string | undefined)?.trim() || null;
      Object.assign(o, { status: 'CANCELLED', cancelReason, cancelledAt: new Date().toISOString() });
      // As in the API: kept in the chat with the professional it was sent to and with each one who quoted.
      const professionals = new Set([
        ...(o.targetProfessional ? [o.targetProfessional.userId] : []),
        ...quotes.filter((q) => q.orderId === o.id && q.status === 'SENT').map((q) => q.professionalId),
      ]);
      for (const q of quotes) if (q.orderId === o.id && q.status === 'SENT') q.status = 'REJECTED';
      const text = `Pedido cancelado por ${me.name?.split(' ')[0] ?? 'você'}.${cancelReason ? ` Motivo: ${cancelReason}` : ''}`;
      for (const proId of professionals)
        pushMessage(conversationFor(proId, o.id), { authorId: ME_ID, orderId: o.id, text, event: 'ORDER_CANCELLED' });
      return o;
    },
  ],
  // The demo user, as a professional, refuses a direct order sent to them.
  [
    'POST',
    /^\/orders\/([^/]+)\/decline$/,
    (m, b) => {
      const a = available.find((x) => x.id === m[1] && x.type === 'DIRECT');
      if (!a || quotedByMe.has(a.id) || declinedByMe.has(a.id)) throw new Error('Este pedido não pode mais ser recusado.');
      declinedByMe.set(a.id, { reason: String(b?.reason ?? '').trim(), at: new Date().toISOString() });
      return {};
    },
  ],
  [
    'POST',
    /^\/orders\/([^/]+)\/reopen$/,
    (m) => {
      const o = orders.find((x) => x.id === m[1])!;
      if (o.status !== 'EXPIRED' && o.status !== 'CANCELLED') throw new Error('Este pedido não pode ser reaberto agora.');
      Object.assign(o, {
        type: 'OPEN',
        status: 'OPEN',
        expiresAt: null,
        cancelReason: null,
        cancelledAt: null,
        noQuoteStage: 0,
        waveStartedAt: new Date().toISOString(),
        startBy: o.startWithinDays ? dayEnd(o.startWithinDays) : null,
      });
      return o;
    },
  ],
  ['POST', /^\/orders\/([^/]+)\/demand-alert$/, () => ({})],
  ['GET', /^\/orders\/([^/]+)\/quotes$/, (m) => quotes.filter((q) => q.orderId === m[1] && q.status !== 'WITHDRAWN')],
  [
    'POST',
    /^\/orders\/([^/]+)\/quotes$/,
    (m, b) => {
      if (quotedByMe.has(m[1])) throw new Error('Você já enviou um orçamento para este pedido.');
      quotedByMe.add(m[1]);
      const a = available.find((x) => x.id === m[1]);
      if (a) a.quote_count += 1;
      const quote = {
        id: id('quote'),
        orderId: m[1],
        amountCents: b.amountCents,
        message: b.message ?? null,
        starts: b.starts,
        status: 'SENT' as const,
        createdAt: new Date().toISOString(),
      };
      if (a)
        myQuotes.unshift({
          ...quote,
          order: {
            id: a.id,
            type: a.type,
            status: 'OPEN',
            description: a.description,
            category: { name: a.category, slug: categories.find((c) => c.name === a.category)!.slug },
            client: { name: a.client.firstName },
          },
        });
      return quote;
    },
  ],
  [
    'POST',
    /^\/quotes\/([^/]+)\/accept$/,
    (m, b) => {
      const q = quotes.find((x) => x.id === m[1])!;
      if (new Date(b.start).getTime() <= Date.now()) throw new Error('Esse horário já passou.');
      q.status = 'ACCEPTED';
      q.starts = [b.start];
      const o = orders.find((x) => x.id === q.orderId)!;
      o.status = 'CLOSED';
      const p = pros.find((x) => x.id === q.professionalId)!;
      const booking: DemoBooking = {
        id: id('booking'),
        orderId: o.id,
        clientId: ME_ID,
        professionalId: p.id,
        status: 'SCHEDULED',
        scheduledStart: b.start,
        startedAt: null,
        completedByProAt: null,
        notDoneAt: null,
        blamedId: null,
        confirmedByClientAt: null,
        completedAt: null,
        order: { type: o.type, description: o.description, category: o.category, address: SAMPLE_ADDRESS },
        quote: { amountCents: q.amountCents, message: q.message, createdAt: q.createdAt },
        createdAt: new Date().toISOString(),
        client: { id: ME_ID, name: me.name, phone: me.phone },
        professional: { userId: p.id, user: { name: p.name, phone: '+5511977776666' } },
        reviews: [],
        conversationId: conversationFor(p.id, o.id),
      };
      bookings.unshift(booking);
      pushMessage(booking.conversationId!, {
        authorId: ME_ID,
        orderId: o.id,
        bookingId: booking.id,
        text: `Orçamento de ${(q.amountCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} aceito`,
      });
      return booking;
    },
  ],
  ['GET', /^\/quotes\/mine$/, () => myQuotes],
  [
    'POST',
    /^\/orders\/([^/]+)\/quotes\/dismiss$/,
    (m) => {
      const refused = quotes.filter((q) => q.orderId === m[1] && (q.status === 'SENT' || q.status === 'PAUSED'));
      for (const q of refused) q.status = 'REJECTED';
      const o = orders.find((x) => x.id === m[1])!;
      o.status = 'OPEN';
      o._count.quotes = 0;
      return { dismissed: refused.length };
    },
  ],
  [
    'POST',
    /^\/quotes\/([^/]+)\/withdraw$/,
    (m) => {
      const q = myQuotes.find((x) => x.id === m[1])!;
      q.status = 'WITHDRAWN';
      const a = available.find((x) => x.id === q.orderId);
      if (a) a.quote_count -= 1;
      return q;
    },
  ],
  [
    'POST',
    /^\/quotes\/([^/]+)\/reject$/,
    (m) => {
      const q = quotes.find((x) => x.id === m[1])!;
      q.status = 'REJECTED';
      // Same as the API: a direct order had only that professional, so the client chooses what to do with it.
      const o = orders.find((x) => x.id === q.orderId);
      if (o?.type === 'DIRECT') o.status = 'EXPIRED';
      return q;
    },
  ],
  [
    'GET',
    /^\/bookings$/,
    (_m, _b, q) =>
      bookings
        .filter((b) => (q.as === 'professional' ? b.professionalId === ME_ID : b.clientId === ME_ID))
        .filter((b) => !q.withUserId || (q.as === 'professional' ? b.clientId : b.professionalId) === q.withUserId)
        .map(bookingSummary),
  ],
  [
    'GET',
    /^\/bookings\/([^/]+)$/,
    (m) => {
      const b = bookings.find((x) => x.id === m[1]);
      if (!b) return b;
      const startCode = b.clientId === ME_ID && b.status === 'SCHEDULED' && !b.startedAt ? DEMO_START_CODE : null;
      return { ...b, startCode, answerUntil: answerUntil(b), reviewUntil: reviewUntil(b) };
    },
  ],
  [
    'POST',
    /^\/bookings\/([^/]+)\/(start|done|confirm|not-done|cancel)$/,
    (m, b) => {
      const booking = bookings.find((x) => x.id === m[1])!;
      const t = new Date().toISOString();
      if (m[2] === 'start' && b.code !== DEMO_START_CODE) throw new Error('Código errado. Confira os 4 números com o cliente.');
      if (m[2] === 'start') Object.assign(booking, { startedAt: t });
      if (m[2] === 'done') Object.assign(booking, { completedByProAt: t });
      if (m[2] === 'not-done') Object.assign(booking, { completedByProAt: null, notDoneAt: t, reviews: [], proStars: undefined });
      if (m[2] === 'confirm') completeDemo(booking);
      if (m[2] === 'cancel') {
        Object.assign(booking, { status: 'CANCELLED', cancelledById: ME_ID, cancelReason: b?.reason ?? null, cancelledAt: t });
        const late = !booking.startedAt && Date.now() - new Date(booking.scheduledStart).getTime() >= LATE_TOLERANCE_MINUTES * 60_000;
        booking.blamedId = late ? booking.professionalId : ME_ID;
        // Who cancelled and why stay in the chat (the demo chats are the ones where the demo user is the client).
        if (booking.clientId === ME_ID) {
          pushMessage(conversationFor(booking.professionalId), {
            authorId: ME_ID,
            orderId: booking.orderId,
            bookingId: booking.id,
            text: `Serviço cancelado por ${me.name?.split(' ')[0] ?? 'você'}. Motivo: ${b?.reason}`,
            event: 'BOOKING_CANCELLED',
          });
        }
      }
      const order = orders.find((o) => o.id === booking.orderId);
      const orderStatus = { COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED', NO_SHOW: 'EXPIRED' } as const;
      if (order && booking.status in orderStatus) order.status = orderStatus[booking.status as keyof typeof orderStatus];
      // Only the booking itself, like the API: the people, order and quote come from GET /bookings/:id.
      const { client: _client, professional: _professional, order: _order, quote: _quote, reviews: _reviews, ...row } = booking;
      return row;
    },
  ],
  [
    'POST',
    /^\/bookings\/([^/]+)\/reviews$/,
    (m, b) => {
      const booking = bookings.find((x) => x.id === m[1])!;
      if (!reviewWindowOpen(booking)) throw new Error('O prazo para avaliar este serviço acabou.');
      booking.reviews.push({ authorId: ME_ID, stars: b.stars, comment: b.comment ?? null });
      // As in the API: the client's review completes the service.
      if (booking.clientId === ME_ID && booking.status === 'SCHEDULED') completeDemo(booking);
      return {};
    },
  ],
  ['GET', /^\/notifications$/, () => notifications],
  [
    'POST',
    /^\/notifications\/seen$/,
    () => {
      for (const n of notifications) n.unread = false;
      return {};
    },
  ],
  [
    'GET',
    /^\/conversations$/,
    () =>
      conversations.map((c) => ({
        ...c,
        messages: (messages[c.id] ?? []).slice(-1),
        activeDeal: activeDeal(c.professionalId),
        myDeal: activeDeal(c.clientId === ME_ID ? c.professionalId : c.clientId),
        standing: standing(c.professionalId),
        blocked: blocked.has(c.professionalId),
        blockedByMe: blocked.has(c.professionalId),
      })),
  ],
  ['GET', /^\/conversations\/([^/]+)\/messages$/, (m) => messages[m[1]] ?? []],
  ['POST', /^\/conversations$/, (_m, b) => ({ id: conversationFor(b.professionalId as string) })],
  [
    'POST',
    /^\/conversations\/([^/]+)\/messages$/,
    (m, b) =>
      conversations.some((c) => c.id === m[1] && blocked.has(c.professionalId))
        ? Promise.reject(new ApiError(403, 'Bloqueado.'))
        : pushMessage(m[1], { authorId: ME_ID, text: b.text ?? null, photoPath: b.photoPath ?? null, orderId: null }),
  ],
  ['GET', /^\/subscriptions\/me$/, () => demoSubscription()],
  [
    'POST',
    /^\/subscriptions\/me\/purchases$/,
    (_m, b) => {
      const renews = b.productId === subscription.store.products.MONTHLY;
      const ends = new Date(Date.now() + 30 * 86_400_000).toISOString();
      Object.assign(subscription, {
        status: 'PREPAID',
        accessUntil: ends,
        nextChargeAt: renews ? ends : null,
        store: {
          ...subscription.store,
          buyAgainAt: renews ? null : new Date(Date.now() + 23 * 86_400_000).toISOString(),
          current: { store: b.store, product: renews ? 'MONTHLY' : 'THIRTY_DAYS', renews, expiresAt: ends, test: false },
        },
      });
      const pro = me.professional;
      if (pro)
        Object.assign(pro, {
          subscriptionActive: true,
          subscriptionStatus: 'PREPAID',
          accessUntil: renews ? null : ends,
          working: !!pro.verifiedAt,
          cardRequiredBy: null,
        });
      return demoSubscription();
    },
  ],
  [
    'POST',
    /^\/subscriptions\/me\/pix$/,
    () => {
      Object.assign(subscription, {
        nextChargeAt: '2027-04-01T15:00:00.000Z',
        chargeOnHold: false,
        cpfOnFile: true,
        billingMethod: 'PIX',
        card: null,
      });
      if (me.professional) Object.assign(me.professional, { cardRequiredBy: null });
      return demoSubscription();
    },
  ],
  [
    'GET',
    /^\/subscriptions\/me\/pix$/,
    () => {
      const due = demoPix();
      const code = { amountCents: 2500, payload: 'CODIGO-DE-DEMONSTRACAO-QUE-NAO-PODE-SER-PAGO', qrCodeBase64: DEMO_QR };
      return { due, code: due?.open ? code : null };
    },
  ],
  // Demo: any valid card is "registered"; only the last digits are kept, as the API does.
  [
    'POST',
    /^\/subscriptions\/me\/activate$/,
    (_m, b) =>
      Object.assign(subscription, {
        // Before the approval nothing has a day to be charged.
        nextChargeAt: me.professional?.verifiedAt ? '2027-04-01T15:00:00.000Z' : null,
        chargeOnHold: !me.professional?.verifiedAt,
        cpfOnFile: true,
        billingMethod: 'CARD',
        card: { brand: 'MASTERCARD', last4: String(b.number).slice(-4) },
      }),
  ],
  [
    'PATCH',
    /^\/subscriptions\/me\/plan$/,
    (_m, b) => {
      subscription.plan = b.plan;
      if (me.professional) me.professional.plan = b.plan;
      return subscription;
    },
  ],
  [
    'POST',
    /^\/subscriptions\/me\/cancel$/,
    // As the API: during the free period it stays free until its last day; otherwise new work stops.
    () => {
      if (subscription.status === 'TRIAL' && new Date(subscription.trialEndsAt).getTime() > Date.now())
        return Object.assign(subscription, { card: null, billingMethod: null, chargeOnHold: false, nextChargeAt: null });
      if (me.professional) Object.assign(me.professional, { subscriptionActive: false, subscriptionStatus: 'CANCELLED', working: false });
      return Object.assign(subscription, { status: 'CANCELLED', card: null, billingMethod: null, chargeOnHold: false, nextChargeAt: null });
    },
  ],
];

export const demoUserId = ME_ID;

/** The one number another demo account has, to see the notice: one account per number. */
const DEMO_TAKEN_PHONE = '+5511988887777';

/** The only code accepted in demo mode, for the e-mail sign-in and for the professional's phone. */
export const DEMO_CODE = '123456';

/**
 * The demo account (e-mail, name, phone and addresses) survives a reload and a sign-out. As in the real
 * app, signing in again with the same e-mail goes straight in; another e-mail is a new account.
 */
/** Right after "Continuar como profissional": free period without a card, documents not sent yet. */
function newDemoProfessional(): MeProfessional {
  return {
    status: 'AVAILABLE',
    plan: 'STANDARD',
    verifiedAt: null,
    verification: null,
    subscriptionActive: true,
    subscriptionStatus: 'TRIAL',
    accessUntil: null,
    working: false,
    activeJobs: 0,
    cardRequiredBy: new Date(new Date(`${FREE_UNTIL}T00:00:00-03:00`).getTime() + 86_400_000).toISOString(),
    pixDue: null,
  };
}

export const DEMO_ACCOUNT_KEY = 'lebre.demo.account';
let accountLoaded = false;

async function loadAccount(): Promise<void> {
  if (accountLoaded) return;
  accountLoaded = true;
  const saved = await AsyncStorage.getItem(DEMO_ACCOUNT_KEY).catch(() => null);
  if (!saved) return;
  const account = JSON.parse(saved) as Partial<Pick<Me, 'name' | 'email' | 'phone' | 'phoneVerifiedAt' | 'photoUrl' | 'professional'>> & {
    addresses?: Address[];
    acceptedLegal?: Partial<Record<LegalDocument, string>>;
  };
  Object.assign(me, {
    name: account.name ?? null,
    email: account.email ?? null,
    phone: account.phone ?? null,
    phoneVerifiedAt: account.phoneVerifiedAt ?? null,
    photoUrl: account.photoUrl ?? null,
    // Accounts saved before the verification step get its fields (documents not sent yet).
    professional: account.professional ? { ...newDemoProfessional(), ...account.professional } : null,
  });
  addresses.splice(0, addresses.length, ...(account.addresses ?? []));
  acceptedLegal = account.acceptedLegal ?? {};
  // Accounts saved before the main address existed: the first one becomes it.
  if (addresses.length && !addresses.some((a) => a.isDefault)) addresses[0].isDefault = true;
}

async function saveAccount(): Promise<void> {
  await AsyncStorage.setItem(
    DEMO_ACCOUNT_KEY,
    JSON.stringify({
      name: me.name,
      email: me.email,
      phone: me.phone,
      phoneVerifiedAt: me.phoneVerifiedAt,
      photoUrl: me.photoUrl,
      professional: me.professional,
      addresses,
      acceptedLegal,
    }),
  ).catch(() => {});
}

/** Sign-in in demo mode: the saved account if the e-mail is the same, otherwise a new one. */
/** As in the real app, "Entrar no Lebre" only takes the e-mail of an account. */
export async function demoAccountExists(email: string): Promise<boolean> {
  await loadAccount();
  return me.email === email;
}

export async function startDemoAccount(email: string): Promise<void> {
  accountLoaded = false;
  await loadAccount();
  if (me.email === email) return;
  Object.assign(me, { name: null, email, phone: null, phoneVerifiedAt: null, photoUrl: null, professional: null });
  addresses.splice(0, addresses.length);
  acceptedLegal = {};
  await saveAccount();
}

export async function demoRequest<T>(method: string, path: string, body: unknown, query: Record<string, unknown> = {}): Promise<T> {
  await loadAccount();
  await delay();
  for (const [m, pattern, handler] of routes) {
    if (m !== method) continue;
    const match = path.match(pattern);
    if (match) return structuredClone(await handler(match, body, query)) as T;
  }
  throw new Error(`Modo demonstração: ${method} ${path} não está disponível.`);
}
