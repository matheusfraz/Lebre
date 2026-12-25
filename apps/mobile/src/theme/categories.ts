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

/** Icon and color for each category slug (seeded categories). Unknown slugs fall back to "more". */
const map: Record<string, { icon: LucideIcon; color: string }> = {
  eletrica: { icon: Zap, color: colors.category.yellow },
  pintura: { icon: PaintRoller, color: colors.category.lilac },
  hidraulica: { icon: Droplet, color: colors.category.sky },
  alvenaria: { icon: Hammer, color: colors.category.coral },
  jardim: { icon: Sprout, color: colors.category.mint },
  montagem: { icon: Wrench, color: colors.category.butter },
  limpeza: { icon: Sparkles, color: colors.category.pink },
  reformas: { icon: Brush, color: colors.category.sky },
  'marido-de-aluguel': { icon: Toolbox, color: colors.category.coral },
  'editor-de-video': { icon: Clapperboard, color: colors.category.lilac },
  'reforco-escolar': { icon: GraduationCap, color: colors.category.mint },
  esteticista: { icon: Flower2, color: colors.category.pink },
};

export function categoryStyle(slug: string): { icon: LucideIcon; color: string } {
  return map[slug] ?? { icon: MoreHorizontal, color: colors.category.white };
}
