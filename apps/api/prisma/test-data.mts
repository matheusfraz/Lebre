/**
 * Test data for trying the app by hand: professionals in every category, clients, and the finished
 * jobs (order, accepted quote, completed booking) behind every review, so stars and comments follow
 * the same rules as real ones. Most of it is in Leopoldina, some in Juiz de Fora.
 *
 *   pnpm --filter @lebre/api db:test-data          creates it (refuses if it is already there)
 *   pnpm --filter @lebre/api db:test-data:remove   removes all of it
 *
 * Every test user has an e-mail ending in TEST_EMAIL_DOMAIN. That is the only mark the removal needs:
 * it deletes those users and everything tied to them, including orders, chats and reviews between a
 * real account and a test user. The users exist only in the app's tables, not in Supabase Auth, so
 * nobody can sign in as them and no e-mail is ever sent to them (".invalid" is a reserved domain
 * that never delivers). Separate from `pnpm db:seed`, which only creates the categories: run that first.
 *
 * Uses DIRECT_URL from apps/api/.env, like the migrations. The numbers are fixed (seeded), so every
 * run creates the same data.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

export const TEST_EMAIL_DOMAIN = 'teste.lebre.invalid';

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error('Set DIRECT_URL in apps/api/.env');
const host = new URL(url).hostname;
const local = ['localhost', '127.0.0.1', '[::1]'].includes(host);
const remove = process.argv.includes('--remove');

// ---------------------------------------------------------------------------------------------
// Fixed random numbers: same data on every run.
let seed = 20261210;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
const chance = (p: number) => rand() < p;
const DAY = 24 * 3600_000;
const MIN = 60_000;
const now = Date.now();
/** Columns are `timestamp without time zone` in UTC, like Prisma writes them: send UTC text, never a local-time Date. */
const at = (ms: number) => new Date(ms).toISOString();

// ---------------------------------------------------------------------------------------------
// Cities (id = IBGE code, as in the cities table) and neighborhoods. Points are around each city's center.
const CITIES = {
  Leopoldina: {
    id: 3138401,
    zip: '36700-000',
    lat: -21.5297,
    lng: -42.6432,
    neighborhoods: ['Centro', 'Bela Vista', 'Rosário', 'São Cristóvão', 'Fábrica', 'Pirineus', 'Meia Laranja', 'Vila Lourdes'],
  },
  'Juiz de Fora': {
    id: 3136702,
    zip: '36010-010',
    lat: -21.7642,
    lng: -43.3496,
    neighborhoods: ['Centro', 'São Mateus', 'Cascatinha', 'Alto dos Passos', 'Granbery', 'Bom Pastor', 'São Pedro', 'Santa Helena'],
  },
} as const;
type City = keyof typeof CITIES;
const STREETS = [
  'Rua Barão de Cotegipe',
  'Rua Cotegipe',
  'Rua Tiradentes',
  'Rua São José',
  'Rua Santos Dumont',
  'Avenida Getúlio Vargas',
  'Rua Sete de Setembro',
  'Rua Quinze de Novembro',
  'Rua Dom Pedro II',
  'Rua Rio Branco',
  'Rua Marechal Deodoro',
  'Rua Padre Anchieta',
];

// ---------------------------------------------------------------------------------------------
// People.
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
  'José',
  'Maria',
  'Antônio',
  'Francisca',
  'Sebastião',
  'Luciana',
  'Márcio',
  'Cláudia',
  'Roberto',
  'Sandra',
  'Wellington',
  'Tatiane',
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
  'Ribeiro',
  'Carvalho',
  'Mendes',
  'Castro',
];
const usedNames = new Set<string>();
const newName = () => {
  for (;;) {
    const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
  }
};

/** What each kind of professional says about their work (the demo's lines plus a few more). */
const DESCRIPTIONS: Record<string, string[]> = {
  eletrica: [
    'Eletricista residencial. Tomadas, chuveiros, disjuntores e quadros de energia.',
    'Instalações elétricas novas e reparos com garantia de 90 dias.',
    'Eletricista predial. Atendo condomínios e comércios.',
    'Troca de fiação antiga e padrão Cemig. Orçamento sem compromisso.',
  ],
  pintura: [
    'Pintura interna e externa, textura e grafiato.',
    'Pintor há 15 anos. Massa corrida, lixamento e acabamento fino.',
    'Pinto portões, grades e fachadas. Material por conta do cliente ou meu.',
    'Pintura de apartamento com móveis protegidos e chão limpo no final.',
  ],
  hidraulica: [
    "Encanador. Vazamentos, caixas d'água e descargas.",
    'Desentupimento de pias, ralos e esgoto, sem quebrar.',
    'Instalação de aquecedores, torneiras e registros.',
    "Caça-vazamento e troca de canos. Limpeza de caixa d'água.",
  ],
  alvenaria: [
    'Pedreiro. Muros, calçadas, contrapiso e reboco.',
    'Assentamento de piso e revestimento. Trabalho caprichado.',
    'Pequenas obras e reparos em alvenaria, com orçamento na hora.',
    'Construção de churrasqueira, muro de arrimo e telhado.',
  ],
  jardim: [
    'Jardineiro. Corte de grama, poda e limpeza de quintal.',
    'Paisagismo e manutenção de jardins residenciais.',
    'Poda de árvores e retirada de entulho verde.',
    'Manutenção mensal de jardins e hortas.',
  ],
  montagem: [
    'Montador de móveis de todas as marcas. Levo as ferramentas.',
    'Montagem e desmontagem para mudança, com cuidado.',
    'Instalo prateleiras, cortinas, quadros e suportes de TV.',
    'Montagem de cozinhas planejadas e guarda-roupas.',
  ],
  limpeza: [
    'Faxina residencial completa, com produtos inclusos.',
    'Limpeza pós-obra e pós-mudança.',
    'Diarista com 8 anos de experiência e boas referências.',
    'Limpeza de sofá, colchão e tapete a seco.',
  ],
  reformas: [
    'Reformas de banheiro e cozinha do início ao fim.',
    'Coordeno a obra toda: alvenaria, elétrica, hidráulica e pintura.',
    'Gesso, drywall e forro. Reformas rápidas e limpas.',
    'Reforma de telhado e impermeabilização de laje.',
  ],
  'marido-de-aluguel': [
    'Pequenos consertos da casa: torneira, tomada, chuveiro e fechadura.',
    'Faço aqueles reparos que vão ficando para depois.',
    'Instalações rápidas e consertos gerais, no mesmo dia.',
    'Troco resistência, instalo varal, conserto porta emperrada.',
  ],
  'editor-de-video': [
    'Edição de vídeos para redes sociais, com legenda e trilha.',
    'Edito vídeos de casamento, aniversário e eventos.',
    'Vídeos institucionais e para lojas, com motion simples.',
    'Cortes para Reels e TikTok a partir de vídeos longos.',
  ],
  'reforco-escolar': [
    'Reforço do 1º ao 5º ano: leitura, escrita e matemática.',
    'Aulas de matemática e física para o ensino fundamental II e médio.',
    'Reforço escolar e ajuda com tarefas, em casa ou online. Preparo para provas.',
    'Professora de português e redação para o Enem.',
  ],
  esteticista: [
    'Limpeza de pele, peeling e hidratação facial.',
    'Design de sobrancelhas, depilação e drenagem linfática.',
    'Massagem relaxante e modeladora, em domicílio ou no meu espaço.',
    'Atendimento estético em domicílio com material descartável.',
  ],
};

/** Orders clients asked for, by category. */
const ORDERS: Record<string, string[]> = {
  eletrica: [
    'Trocar o chuveiro elétrico que queimou.',
    'Instalar 3 tomadas novas na cozinha.',
    'Disjuntor desarmando toda hora quando liga o chuveiro.',
    'Instalar ventilador de teto no quarto.',
  ],
  pintura: [
    'Pintar a sala e o corredor, uns 40 m².',
    'Pintar o muro da frente e o portão.',
    'Parede do banheiro com mofo, precisa tratar e pintar.',
    'Pintar um quarto de criança de duas cores.',
  ],
  hidraulica: [
    'Vazamento embaixo da pia da cozinha.',
    'Descarga do banheiro não para de correr.',
    "Limpar a caixa d'água de 1000 litros.",
    'Ralo do box entupido.',
  ],
  alvenaria: [
    'Fazer uma calçada de uns 10 metros.',
    'Rebocar uma parede da área externa.',
    'Assentar piso na varanda.',
    'Levantar um muro baixo no fundo do quintal.',
  ],
  jardim: [
    'Cortar a grama e podar as plantas do quintal.',
    'Podar uma árvore grande que está encostando no telhado.',
    'Limpeza geral do terreno.',
    'Montar uma horta pequena em canteiros.',
  ],
  montagem: [
    'Montar um guarda-roupa de 6 portas.',
    'Montar cama box e cômoda.',
    'Instalar suporte de TV na parede da sala.',
    'Desmontar e montar móveis na mudança.',
  ],
  limpeza: [
    'Faxina completa em casa de 3 quartos.',
    'Limpeza pós-obra de um apartamento.',
    'Limpar sofá de 3 lugares.',
    'Faxina quinzenal.',
  ],
  reformas: [
    'Reformar o banheiro: trocar piso e louças.',
    'Colocar forro de gesso na sala.',
    'Telhado com goteira em dois pontos.',
    'Trocar a bancada da cozinha.',
  ],
  'marido-de-aluguel': [
    'Trocar a resistência do chuveiro e uma torneira.',
    'Instalar varal e prateleiras na lavanderia.',
    'Porta do quarto arrastando no chão.',
    'Trocar a fechadura da porta da frente.',
  ],
  'editor-de-video': [
    'Editar o vídeo do aniversário de 15 anos.',
    'Fazer 4 vídeos curtos para o Instagram da loja.',
    'Editar vídeo de apresentação da empresa.',
    'Montar retrospectiva com fotos e vídeos da família.',
  ],
  'reforco-escolar': [
    'Reforço de matemática para meu filho do 6º ano.',
    'Ajuda com leitura para criança de 7 anos.',
    'Aulas de redação para o Enem.',
    'Preparo para prova de recuperação de física.',
  ],
  esteticista: [
    'Limpeza de pele.',
    'Design de sobrancelha com henna.',
    'Drenagem linfática, pacote de 5 sessões.',
    'Massagem relaxante em domicílio.',
  ],
};

/** Price range in reais, by category. */
const PRICES: Record<string, [number, number]> = {
  eletrica: [80, 450],
  pintura: [300, 2500],
  hidraulica: [80, 400],
  alvenaria: [400, 3000],
  jardim: [80, 400],
  montagem: [100, 450],
  limpeza: [150, 400],
  reformas: [800, 6000],
  'marido-de-aluguel': [60, 250],
  'editor-de-video': [120, 900],
  'reforco-escolar': [60, 400],
  esteticista: [60, 450],
};

/** Second and third categories a professional may also serve (at most 3 in all). */
const RELATED: Record<string, string[]> = {
  eletrica: ['marido-de-aluguel', 'reformas'],
  pintura: ['reformas'],
  hidraulica: ['marido-de-aluguel'],
  alvenaria: ['reformas', 'pintura'],
  jardim: ['limpeza'],
  montagem: ['marido-de-aluguel'],
  limpeza: ['jardim'],
  reformas: ['alvenaria', 'pintura'],
  'marido-de-aluguel': ['montagem', 'eletrica'],
  'editor-de-video': [],
  'reforco-escolar': [],
  esteticista: [],
};

const GOOD = [
  'Excelente profissional, recomendo!',
  'Pontual, educado e caprichoso.',
  'Cobrou o combinado e deixou tudo limpo.',
  'Resolveu rápido e explicou o que fez.',
  'Muito atencioso. Vou chamar de novo.',
  'Trabalho bem feito, chegou no horário.',
  'Ótimo atendimento do começo ao fim.',
  'Super indico, gente de confiança.',
];
const OK = [
  'Bom serviço, só atrasou um pouco.',
  'Ficou bom, mas demorou mais do que o combinado.',
  'Serviço ok, preço justo.',
  'Resolveu, mas deixou um pouco de sujeira.',
];
const BAD = ['Chegou bem atrasado e não avisou.', 'Tive que pedir para refazer uma parte.', 'Não ficou como combinamos.'];
const SPECIFIC: Record<string, string[]> = {
  eletrica: ['Achou o curto que ninguém achava.', 'Chuveiro funcionando perfeito agora.'],
  pintura: ['A parede ficou lisinha, sem marca de rolo.', 'Protegeu os móveis e o chão direitinho.'],
  hidraulica: ['Acabou o vazamento, não quebrou nada.', 'Desentupiu em meia hora.'],
  alvenaria: ['Calçada ficou nivelada e bonita.', 'Piso assentado com capricho.'],
  jardim: ['Quintal ficou outro.', 'Levou todo o entulho embora.'],
  montagem: ['Montou o guarda-roupa em duas horas, tudo firme.', 'Trouxe as ferramentas e não riscou nada.'],
  limpeza: ['Casa brilhando!', 'Muito caprichosa, cuidou de cada canto.'],
  reformas: ['Banheiro ficou lindo, no prazo.', 'Organizado e cumpriu o cronograma.'],
  'marido-de-aluguel': ['Resolveu um monte de coisa numa visita só.', 'Prático e honesto no preço.'],
  'editor-de-video': ['O vídeo ficou emocionante, a família amou.', 'Entregou antes do prazo e aceitou ajustes.'],
  'reforco-escolar': ['Meu filho melhorou muito nas notas.', 'Paciente e didática.'],
  esteticista: ['Pele ficou ótima, ambiente muito limpo.', 'Sobrancelha perfeita.'],
};
const CLIENT_QUESTIONS = [
  'Oi! Você consegue vir essa semana?',
  'Boa tarde, preciso que traga o material?',
  'Olá, atende sábado?',
  'Oi, consegue me passar uma ideia de prazo?',
];
const PRO_ANSWERS = [
  'Consigo sim, mandei o orçamento.',
  'Boa tarde! Levo tudo, já está no orçamento.',
  'Atendo sim, pode ficar tranquilo(a).',
  'Em um dia resolvo. Qualquer dúvida é só chamar.',
];

// ---------------------------------------------------------------------------------------------
const client = new pg.Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false } });
await client.connect();
const q = (text: string, values: unknown[] = []) => client.query(text, values);
const testUsers = `(SELECT id FROM users WHERE email LIKE '%@${TEST_EMAIL_DOMAIN}')`;

try {
  console.log(`Database: ${host}`);
  if (remove) {
    await removeAll();
  } else {
    const { rows } = await q(`SELECT count(*)::int AS n FROM users WHERE email LIKE '%@${TEST_EMAIL_DOMAIN}'`);
    if (rows[0].n > 0) throw new Error(`There are already ${rows[0].n} test users. Run db:test-data:remove first.`);
    await create();
  }
} finally {
  await client.end();
}

/** Deletes every test user and everything tied to them, in one transaction. */
async function removeAll() {
  await q('BEGIN');
  try {
    const bookings = `(SELECT id FROM bookings WHERE client_id IN ${testUsers} OR professional_id IN ${testUsers})`;
    const orders = `(SELECT id FROM orders WHERE client_id IN ${testUsers} OR target_professional_id IN ${testUsers})`;
    const conversations = `(SELECT id FROM conversations WHERE client_id IN ${testUsers} OR professional_id IN ${testUsers})`;
    const steps: Array<[string, string]> = [
      ['reviews', `DELETE FROM reviews WHERE booking_id IN ${bookings} OR author_id IN ${testUsers} OR target_id IN ${testUsers}`],
      ['messages', `DELETE FROM messages WHERE conversation_id IN ${conversations} OR author_id IN ${testUsers}`],
      ['conversations', `DELETE FROM conversations WHERE id IN ${conversations}`],
      ['incidents', `DELETE FROM incidents WHERE booking_id IN ${bookings} OR professional_id IN ${testUsers}`],
      ['bookings', `DELETE FROM bookings WHERE id IN ${bookings} OR order_id IN ${orders}`],
      ['quotes', `DELETE FROM quotes WHERE professional_id IN ${testUsers} OR order_id IN ${orders}`],
      ['orders', `DELETE FROM orders WHERE id IN ${orders}`],
      ['reports', `DELETE FROM reports WHERE author_id IN ${testUsers} OR target_id IN ${testUsers}`],
      // Addresses, profiles, categories, metrics, subscriptions, favorites and notifications go with the user (cascade).
      ['users', `DELETE FROM users WHERE id IN ${testUsers}`],
    ];
    for (const [table, sql] of steps) {
      const { rowCount } = await q(sql);
      if (rowCount) console.log(`  ${table}: ${rowCount} removed`);
    }
    await q('COMMIT');
    console.log('Test data removed.');
  } catch (error) {
    await q('ROLLBACK');
    throw error;
  }
}

async function create() {
  const { rows: categoryRows } = await q('SELECT id, slug, name FROM categories WHERE active');
  const categoryId = new Map<string, string>(categoryRows.map((c: { id: string; slug: string }) => [c.slug, c.id]));
  const missing = Object.keys(DESCRIPTIONS).filter((slug) => !categoryId.has(slug));
  if (missing.length) throw new Error(`Missing categories (${missing.join(', ')}). Run pnpm db:seed first.`);

  let serial = 0;
  const email = (kind: 'cliente' | 'profissional') => `${kind}${String(++serial).padStart(3, '0')}@${TEST_EMAIL_DOMAIN}`;
  const phone = () => `+55329${String(88000000 + serial).padStart(8, '0')}`;

  const insertUser = async (name: string, kind: 'cliente' | 'profissional', createdAt: number) => {
    const id = randomUUID();
    const mail = email(kind);
    // Only professionals confirm their phone (by SMS, in the verification).
    await q(
      `INSERT INTO users (id, name, phone, phone_verified_at, email, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $6)`,
      [id, name, phone(), kind === 'profissional' ? at(createdAt + DAY) : null, mail, at(createdAt)],
    );
    return id;
  };
  const insertAddress = async (userId: string, city: City) => {
    const c = CITIES[city];
    const id = randomUUID();
    await q(
      `INSERT INTO addresses (id, user_id, label, text, neighborhood, city, state, city_id, zip_code, latitude, longitude, is_default)
       VALUES ($1, $2, 'Casa', $3, $4, $5, 'MG', $9, $6, $7, $8, true)`,
      [
        id,
        userId,
        `${pick(STREETS)}, ${int(10, 990)}`,
        pick(c.neighborhoods),
        city,
        c.zip,
        c.lat + (rand() - 0.5) * 0.02,
        c.lng + (rand() - 0.5) * 0.02,
        c.id,
      ],
    );
    return id;
  };

  await q('BEGIN');
  try {
    // Clients: 3 in Leopoldina for each 1 in Juiz de Fora.
    const clients: Record<City, Array<{ id: string; addressId: string }>> = { Leopoldina: [], 'Juiz de Fora': [] };
    for (let i = 0; i < 48; i++) {
      const city: City = i % 4 === 3 ? 'Juiz de Fora' : 'Leopoldina';
      const id = await insertUser(newName(), 'cliente', now - int(240, 300) * DAY);
      clients[city].push({ id, addressId: await insertAddress(id, city) });
    }

    // Professionals also hire other professionals: about 1 job in 4 is for one of them, so their profiles
    // carry reviews as a client too and some reviews are written by professionals.
    const prosAsClients: Record<City, Array<{ id: string; addressId: string }>> = { Leopoldina: [], 'Juiz de Fora': [] };

    // Professionals: 6 per category, 5 in Leopoldina and 1 in Juiz de Fora. The 5th of each has no jobs yet.
    let pros = 0;
    let jobs = 0;
    let jobsForPros = 0;
    let clientReviews = 0;
    for (const slug of Object.keys(DESCRIPTIONS)) {
      for (let n = 0; n < 6; n++) {
        const city: City = n === 5 ? 'Juiz de Fora' : 'Leopoldina';
        const isNew = n === 4;
        const createdAt = isNew ? now - int(3, 20) * DAY : now - int(200, 230) * DAY;
        const id = await insertUser(newName(), 'profissional', createdAt);
        const homeId = await insertAddress(id, city);
        await q(
          `INSERT INTO professional_profiles (user_id, description, city_id, city, state, verified_at, created_at, updated_at)
           VALUES ($1, $2, $3, $4, 'MG', $5, $6, $6)`,
          [id, DESCRIPTIONS[slug][n % DESCRIPTIONS[slug].length], CITIES[city].id, city, at(createdAt + 2 * DAY), at(createdAt)],
        );
        // Free trial still running, like every professional today.
        await q(`INSERT INTO subscriptions (id, professional_id, trial_ends_at, created_at, updated_at) VALUES ($1, $2, $3, $4, $4)`, [
          randomUUID(),
          id,
          at(now + 120 * DAY),
          at(createdAt),
        ]);
        const slugs = [slug, ...RELATED[slug].filter(() => chance(0.4))].slice(0, 3);
        for (const s of slugs)
          await q('INSERT INTO professional_categories (professional_id, category_id) VALUES ($1, $2)', [id, categoryId.get(s)]);
        pros++;
        prosAsClients[city].push({ id, addressId: homeId });

        // Finished jobs, each with the client's review and usually the professional's stars for the client.
        if (isNew) continue;
        // This professional's usual level: most are good, one per category (the 4th) is weaker.
        const quality = n === 3 ? 3.2 + rand() * 0.5 : 4.3 + rand() * 0.65;
        const total = int(3, 16);
        for (let j = 0; j < total; j++) {
          const otherPros = prosAsClients[city].filter((p) => p.id !== id);
          const forPro = otherPros.length > 0 && chance(0.25);
          const c = forPro ? pick(otherPros) : pick(clients[city]);
          if (forPro) jobsForPros++;
          const jobSlug = chance(0.8) ? slug : pick(slugs);
          const completedAt = now - int(8, 190) * DAY - int(0, 600) * MIN;
          const orderAt = completedAt - int(2, 10) * DAY;
          const quoteAt = orderAt + int(8, 300) * MIN;
          const startAt = completedAt - int(1, 6) * 60 * MIN;
          const direct = chance(0.3);
          const [low, high] = PRICES[jobSlug];
          const amount = Math.round(int(low, high) / 10) * 1000;

          const orderId = randomUUID();
          await q(
            `INSERT INTO orders (id, client_id, category_id, type, target_professional_id, description, address_id, urgency, status, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'COMPLETED', $9, $10)`,
            [
              orderId,
              c.id,
              categoryId.get(jobSlug),
              direct ? 'DIRECT' : 'OPEN',
              direct ? id : null,
              pick(ORDERS[jobSlug]),
              c.addressId,
              pick(['WITHIN_24H', 'WITHIN_7D', 'WITHIN_30D']),
              at(orderAt),
              at(completedAt),
            ],
          );
          await q(`INSERT INTO order_visibility (order_id, professional_id, wave, score, released_at) VALUES ($1, $2, 1, 50, $3)`, [
            orderId,
            id,
            at(orderAt),
          ]);
          const quoteId = randomUUID();
          await q(
            `INSERT INTO quotes (id, order_id, professional_id, amount_cents, message, proposed_start_date, status, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, 'ACCEPTED', $7, $7)`,
            [quoteId, orderId, id, amount, chance(0.6) ? 'Valor com material incluso.' : null, at(startAt), at(quoteAt)],
          );
          const bookingId = randomUUID();
          await q(
            `INSERT INTO bookings (id, order_id, quote_id, professional_id, client_id, scheduled_start, status, started_at,
                                   completed_by_pro_at, confirmed_by_client_at, completed_at, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, 'COMPLETED', $6, $7, $8, $8, $9, $8)`,
            [
              bookingId,
              orderId,
              quoteId,
              id,
              c.id,
              at(startAt),
              at(completedAt - 10 * MIN),
              at(completedAt),
              at(quoteAt + int(30, 600) * MIN),
            ],
          );

          // Conversation: one per client and professional, with a question and an answer the first time.
          const { rows: conv } = await q(
            `INSERT INTO conversations (id, order_id, client_id, professional_id, created_at, last_message_at)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (client_id, professional_id) DO UPDATE SET order_id = EXCLUDED.order_id, last_message_at = EXCLUDED.last_message_at
             RETURNING id, (xmax = 0) AS created`,
            [randomUUID(), orderId, c.id, id, at(orderAt), at(quoteAt + 20 * MIN)],
          );
          if (conv[0].created) {
            await q(
              `INSERT INTO messages (id, conversation_id, author_id, text, order_id, read_at, created_at) VALUES ($1, $2, $3, $4, $5, $6, $6)`,
              [randomUUID(), conv[0].id, c.id, pick(CLIENT_QUESTIONS), orderId, at(orderAt + 5 * MIN)],
            );
            await q(
              `INSERT INTO messages (id, conversation_id, author_id, text, order_id, read_at, created_at) VALUES ($1, $2, $3, $4, $5, $6, $6)`,
              [randomUUID(), conv[0].id, id, pick(PRO_ANSWERS), orderId, at(quoteAt + 20 * MIN)],
            );
          }

          // Reviews: blind until both reviewed or 7 days passed, all long revealed by now.
          const stars = Math.max(1, Math.min(5, Math.round(quality + (rand() - 0.5) * 1.2)));
          const comments =
            stars >= 5 ? [...GOOD, ...SPECIFIC[jobSlug]] : stars === 4 ? [...GOOD, ...OK] : stars === 3 ? [...OK, ...BAD] : BAD;
          const clientReviewAt = completedAt + int(1, 72 * 60) * MIN;
          const proReviews = chance(0.85);
          const proReviewAt = completedAt + int(1, 48 * 60) * MIN;
          const revealAt = proReviews ? Math.max(clientReviewAt, proReviewAt) : completedAt + 7 * DAY;
          await q(
            `INSERT INTO reviews (id, booking_id, author_id, target_id, stars, comment, about, reveal_at, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, 'PROFESSIONAL', $7, $8)`,
            [randomUUID(), bookingId, c.id, id, stars, chance(0.75) ? pick(comments) : null, at(revealAt), at(clientReviewAt)],
          );
          if (proReviews) {
            await q(
              `INSERT INTO reviews (id, booking_id, author_id, target_id, stars, comment, about, reveal_at, created_at)
               VALUES ($1, $2, $3, $4, $5, NULL, 'CLIENT', $6, $7)`,
              [randomUUID(), bookingId, id, c.id, chance(0.75) ? 5 : chance(0.7) ? 4 : 3, at(revealAt), at(proReviewAt)],
            );
            clientReviews++;
          }
          jobs++;
        }
      }
    }

    // Ranking numbers, the same calculation the API job runs every 15 minutes (ranking.service refreshMetrics).
    await q(`
      INSERT INTO professional_metrics (professional_id, adjusted_rating, rating_count, avg_response_minutes,
                                        bookings_this_month, opportunity_share, updated_at)
      SELECT p.user_id,
             COALESCE((SUM(r.stars) + 4.0 * 5) / (COUNT(r.id) + 5), 4.0),
             COUNT(r.id),
             resp.avg_minutes,
             COALESCE(b.month_count, 0),
             COALESCE(b.month_count::float / NULLIF(totals.total, 0), 0),
             now()
      FROM professional_profiles p
      LEFT JOIN reviews r ON r.target_id = p.user_id AND r.about = 'PROFESSIONAL' AND r.reveal_at <= (now() AT TIME ZONE 'UTC')
      LEFT JOIN LATERAL (
        SELECT AVG(EXTRACT(EPOCH FROM (q.created_at - v.released_at)) / 60.0) AS avg_minutes
        FROM quotes q
        JOIN order_visibility v ON v.order_id = q.order_id AND v.professional_id = q.professional_id
        WHERE q.professional_id = p.user_id AND q.created_at > now() - interval '90 days'
      ) resp ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*) AS month_count FROM bookings bk
        WHERE bk.professional_id = p.user_id AND bk.created_at >= date_trunc('month', now())
      ) b ON true
      CROSS JOIN LATERAL (SELECT COUNT(*) AS total FROM bookings WHERE created_at >= date_trunc('month', now())) totals
      WHERE p.user_id IN ${testUsers}
      GROUP BY p.user_id, resp.avg_minutes, b.month_count, totals.total
      ON CONFLICT (professional_id) DO UPDATE SET
        adjusted_rating = EXCLUDED.adjusted_rating, rating_count = EXCLUDED.rating_count,
        avg_response_minutes = EXCLUDED.avg_response_minutes, bookings_this_month = EXCLUDED.bookings_this_month,
        opportunity_share = EXCLUDED.opportunity_share, updated_at = now()
    `);

    await q('COMMIT');
    const clientsTotal = clients.Leopoldina.length + clients['Juiz de Fora'].length;
    console.log(`Created ${pros} professionals and ${clientsTotal} clients (e-mails @${TEST_EMAIL_DOMAIN}),`);
    console.log(
      `${jobs} completed jobs with the client's review (${jobsForPros} hired by another professional), ${clientReviews} with stars for the client.`,
    );
  } catch (error) {
    await q('ROLLBACK');
    throw error;
  }
}
