import type { ReactNode } from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme';

/** The stronger colors of the hares on the home carousel, for the drawings next to the purple and yellow of the brand. */
const BLUE = '#2499E9';
const RED = '#F84D3E';
const GREEN = '#26AC68';
const PINK = '#F78FC4';
const STEEL = '#B8BCCB';

/** Soft disc behind each drawing. */
const DISC = {
  yellow: '#FFE7A1',
  lilac: '#D9CFFF',
  sky: '#CDEFFF',
  coral: '#FFD9CC',
  mint: '#CFF5DF',
  pink: '#FFE0F1',
  lavender: colors.purpleSoft,
};

interface Drawing {
  disc: string;
  /** In a 64 x 64 box, with the outline set by `CategoryDrawing`. */
  shapes: ReactNode;
}

/** What each category works with, by its slug. `all` is "Ver todas"; `more` is for a category without a drawing yet. */
const DRAWINGS: Record<string, Drawing> = {
  eletrica: {
    disc: DISC.yellow,
    shapes: (
      <>
        <Path d="M32 6 A18 18 0 0 1 43 38.2 C40.5 40.2 40 42 40 45 H24 C24 42 23.5 40.2 21 38.2 A18 18 0 0 1 32 6 Z" fill={colors.yellow} />
        <Path d="M35 14 L26 26.5 H32 L29.5 36 L38.5 23.5 H32.5 Z" fill={colors.white} strokeWidth={2.2} />
        <Rect x={24} y={45} width={16} height={8} rx={2} fill={STEEL} />
        <Path d="M28 53 H36 V55 A4 4 0 0 1 28 55 Z" fill={colors.ink} />
      </>
    ),
  },
  pintura: {
    disc: DISC.lilac,
    shapes: (
      <>
        <Path d="M46 17 H55 V31 H33 V38" />
        <Path d="M13 22 V32 A3.5 3.5 0 0 0 20 32 V28 A3 3 0 0 1 26 28 V22 Z" fill={colors.purple} />
        <Rect x={8} y={9} width={38} height={15} rx={4} fill={colors.purple} />
        <Path d="M14 14 H28" stroke={colors.white} strokeWidth={2.5} />
        <Rect x={28.5} y={38} width={9} height={19} rx={3.5} fill={colors.yellow} />
      </>
    ),
  },
  hidraulica: {
    disc: DISC.sky,
    shapes: (
      <>
        <Rect x={31} y={13} width={7} height={10} rx={0} fill={STEEL} />
        <Rect x={22} y={7} width={25} height={7} rx={3.5} fill={RED} />
        <Path d="M11 22 H39 A14 14 0 0 1 53 36 V41 H41 V38 A3 3 0 0 0 38 35 H11 Z" fill={STEEL} />
        <Rect x={6} y={18} width={7} height={21} rx={2.5} fill={colors.white} />
        <Path d="M47 45 C50.5 49.5 52.5 51.8 52.5 54 A5.5 5.5 0 0 1 41.5 54 C41.5 51.8 43.5 49.5 47 45 Z" fill={BLUE} />
      </>
    ),
  },
  alvenaria: {
    disc: DISC.coral,
    shapes: (
      <>
        <Rect x={6} y={44} width={25} height={13} rx={2.5} fill={RED} />
        <Rect x={33} y={44} width={25} height={13} rx={2.5} fill={RED} />
        <Rect x={19} y={31} width={26} height={13} rx={2.5} fill={RED} />
        <Path d="M39 17 L45 14.5" />
        <Path d="M7 25 L35 7 L40 22 Z" fill={STEEL} />
        <Path d="M44 11.5 L56 6.5 A3.6 3.6 0 0 1 58.8 13.2 L46.8 18.2 Z" fill={colors.yellow} />
      </>
    ),
  },
  jardim: {
    disc: DISC.mint,
    shapes: (
      <>
        <Path d="M32 34 V19" />
        <Path d="M32 29 C19 30 12 23 11 13 C24 11 32 18 32 29 Z" fill={GREEN} />
        <Path d="M32 22 C32 11 40 5 53 6 C53 18 45 24 32 22 Z" fill={GREEN} />
        <Path d="M18 40 H46 L42.5 57 H21.5 Z" fill={colors.yellow} />
        <Rect x={14} y={33} width={36} height={9} rx={2.5} fill={colors.yellow} />
      </>
    ),
  },
  montagem: {
    disc: DISC.yellow,
    shapes: (
      <>
        <Path
          d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"
          fill={STEEL}
          transform="translate(3 3) scale(2.45)"
          strokeWidth={1.22}
        />
        <Path d="M45 36 L55 41.8 V53.2 L45 59 L35 53.2 V41.8 Z" fill={colors.yellow} />
        <Circle cx={45} cy={47.5} r={4.2} fill={colors.white} />
      </>
    ),
  },
  limpeza: {
    disc: DISC.pink,
    shapes: (
      <>
        <Path d="M21 33 C21 28 27 28 27 21 H39 C39 28 45 28 45 33 V53 A4 4 0 0 1 41 57 H25 A4 4 0 0 1 21 53 Z" fill={PINK} />
        <Rect x={21} y={37} width={24} height={11} rx={0} fill={colors.white} />
        <Path d="M42 15 C46 17 47 20 47 24" />
        <Path d="M22 7 H39 A6 6 0 0 1 45 13 V16 H22 Z" fill={BLUE} />
        <Rect x={27} y={16} width={12} height={6} rx={0} fill={colors.white} />
        <Path d="M15 6 L9 4 M14 11.5 H7 M15 17 L9 19" />
      </>
    ),
  },
  reformas: {
    disc: DISC.sky,
    shapes: (
      <>
        <Path d="M13 28 V53 A3 3 0 0 0 16 56 H48 A3 3 0 0 0 51 53 V28 L32 13 Z" fill={colors.white} />
        <Rect x={41} y={10} width={7} height={13} rx={0} fill={STEEL} />
        <Path d="M32 8 L58 29 L53.5 34 L32 17 L10.5 34 L6 29 Z" fill={BLUE} />
        <Path d="M26 56 V43 A6 6 0 0 1 38 43 V56 Z" fill={colors.yellow} />
      </>
    ),
  },
  'marido-de-aluguel': {
    disc: DISC.coral,
    shapes: (
      <>
        <Path d="M22 24 V17 A5 5 0 0 1 27 12 H37 A5 5 0 0 1 42 17 V24" />
        <Rect x={6} y={23} width={52} height={32} rx={5} fill={RED} />
        <Path d="M6 37 H58" />
        <Rect x={27} y={32} width={10} height={11} rx={2.5} fill={colors.yellow} />
      </>
    ),
  },
  'editor-de-video': {
    disc: DISC.lilac,
    shapes: (
      <>
        <Rect x={8} y={27} width={48} height={29} rx={4} fill={colors.purple} />
        <Path d="M8 19 L52 7 L54.5 16 L10.5 28 Z" fill={colors.white} />
        <Path d="M19 16 L25 24 M31 12.7 L37 20.7 M43 9.5 L49 17.5" strokeWidth={4} />
        <Path d="M27.5 34.5 L40 41.5 L27.5 48.5 Z" fill={colors.white} />
      </>
    ),
  },
  'reforco-escolar': {
    disc: DISC.mint,
    shapes: (
      <>
        <Path d="M16 30 V44 C16 52 48 52 48 44 V30 Z" fill={colors.white} />
        <Path d="M32 11 L60 25 L32 39 L4 25 Z" fill={GREEN} />
        <Path d="M32 25 L54 31 V43" />
        <Circle cx={54} cy={46.5} r={4} fill={colors.yellow} />
      </>
    ),
  },
  esteticista: {
    disc: DISC.pink,
    shapes: (
      <>
        <Path d="M32 34 V58" />
        <Path d="M32 56 C22 57 17 52 16 45 C26 44 31 48 32 56 Z" fill={GREEN} />
        <Path d="M32 56 C42 57 47 52 48 45 C38 44 33 48 32 56 Z" fill={GREEN} />
        <Circle cx={32} cy={11} r={8} fill={PINK} />
        <Circle cx={41.5} cy={18} r={8} fill={PINK} />
        <Circle cx={38} cy={29} r={8} fill={PINK} />
        <Circle cx={26} cy={29} r={8} fill={PINK} />
        <Circle cx={22.5} cy={18} r={8} fill={PINK} />
        <Circle cx={32} cy={21} r={6} fill={colors.yellow} />
      </>
    ),
  },
  all: {
    disc: DISC.lavender,
    shapes: (
      <>
        <Rect x={9} y={9} width={20} height={20} rx={5} fill={colors.purple} />
        <Rect x={35} y={9} width={20} height={20} rx={5} fill={colors.yellow} />
        <Rect x={9} y={35} width={20} height={20} rx={5} fill={colors.yellow} />
        <Rect x={35} y={35} width={20} height={20} rx={5} fill={colors.purple} />
      </>
    ),
  },
  more: {
    disc: DISC.lavender,
    shapes: (
      <>
        <Circle cx={13} cy={32} r={6.5} fill={colors.purple} />
        <Circle cx={32} cy={32} r={6.5} fill={colors.yellow} />
        <Circle cx={51} cy={32} r={6.5} fill={colors.purple} />
      </>
    ),
  },
};

/** The drawing of a category, in the style of the hares: flat colors, thick black outline, on a round background. */
export function CategoryDrawing({ slug, size, disc }: { slug: string; size: number; disc?: string }) {
  const drawing = DRAWINGS[slug] ?? DRAWINGS.more;
  return (
    <Svg width={size} height={size} viewBox="-4 -4 72 72">
      <Circle cx={32} cy={32} r={34} fill={disc ?? drawing.disc} />
      <G stroke={colors.ink} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" fill="none">
        {drawing.shapes}
      </G>
    </Svg>
  );
}
