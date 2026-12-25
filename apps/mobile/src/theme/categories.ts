import {
  Brush,
  Clapperboard,
  Droplet,
  Flower2,
  GraduationCap,
  Hammer,
  type LucideIcon,
  MoreHorizontal,
  PaintRoller,
  Sparkles,
  Sprout,
  Toolbox,
  Wrench,
  Zap,
} from 'lucide-react-native';
import { colors } from './tokens';

type CategoryColor = keyof typeof colors.category;

/** Lighter colors for the panel of categories, where all of them are side by side. */
const soft: Record<CategoryColor, string> = {
  yellow: '#FFE99F',
  butter: '#FFF1C9',
  lilac: '#DDD3FF',
  sky: '#CDEFFF',
  coral: '#FFD9CC',
  mint: '#D2F6E0',
  pink: '#FFE1F2',
  white: colors.white,
};

/** Icon and color for each category slug (seeded categories). Unknown slugs fall back to "more". */
const map: Record<string, { icon: LucideIcon; color: CategoryColor }> = {
  eletrica: { icon: Zap, color: 'yellow' },
  pintura: { icon: PaintRoller, color: 'lilac' },
  hidraulica: { icon: Droplet, color: 'sky' },
  alvenaria: { icon: Hammer, color: 'coral' },
  jardim: { icon: Sprout, color: 'mint' },
  montagem: { icon: Wrench, color: 'butter' },
  limpeza: { icon: Sparkles, color: 'pink' },
  reformas: { icon: Brush, color: 'sky' },
  'marido-de-aluguel': { icon: Toolbox, color: 'coral' },
  'editor-de-video': { icon: Clapperboard, color: 'lilac' },
  'reforco-escolar': { icon: GraduationCap, color: 'mint' },
  esteticista: { icon: Flower2, color: 'pink' },
};

interface CategoryStyle {
  icon: LucideIcon;
  color: string;
  softColor: string;
}

export function categoryStyle(slug: string): CategoryStyle {
  const { icon, color } = map[slug] ?? { icon: MoreHorizontal, color: 'white' };
  return { icon, color: colors.category[color], softColor: soft[color] };
}
