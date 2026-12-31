/**
 * Lebre visual language: brand purple and yellow over a soft lavender graph paper. Surfaces are white and have no
 * outline. The black outline with the solid shadow is the signature of the brand, kept for the hare, the round
 * categories, the cards that switch between the lists of a page, the photo and the first card of a profile, my photo on the home screen and the one yellow action of a screen.
 */
export const colors = {
  purple: '#6C47F5',
  purpleDark: '#5433D6',
  purpleSoft: '#EDE8FF',
  /** Fill of round things next to purple: category icons, people without a photo in a list. */
  purpleLight: '#DDD3FF',
  lavender: '#F5F3FE',
  gridLine: '#ECE7FD',
  /** Edge of what is typed in or ticked. */
  /** A main action that cannot be used yet. */
  resting: '#E3DDF7',
  control: '#CFC6EE',
  yellow: '#FFD23F',
  /** Stars of a rating: a yellow that holds on white without an outline. */
  star: '#F9B810',
  yellowSoft: '#FFF6D6',
  ink: '#111114',
  text: '#16161D',
  muted: '#5E5C70',
  subtle: '#8F8BA6',
  white: '#FFFFFF',
  danger: '#C8312B',
  success: '#1E9E5A',
  successSoft: '#C9F3DA',
  successFaint: '#E9FAF0',
  category: {
    yellow: '#FFD23F',
    lilac: '#C7B8FF',
    sky: '#A9E4FF',
    coral: '#FFB8A2',
    mint: '#B9F2D0',
    butter: '#FFE7A1',
    pink: '#FFD0EC',
    white: '#FFFFFF',
  },
} as const;

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const border = { width: 2.5, color: colors.ink } as const;

/** Space and icon of the cards of orders. */
export const orderCard = { padding: spacing.lg, gap: spacing.md, icon: 54 } as const;

/** Round lower corners of the colored top of a page. */
export const HERO_RADIUS = 28;

/** Offset of the solid shadow of the brand: the yellow action and the round categories. */
export const shadowOffset = 4;

/** Soft shadow, in the purple of the brand, under the card that matters most on a page. */
export const lift = { boxShadow: '0px 8px 22px rgba(76, 48, 190, 0.10)' } as const;

export const font = {
  regular: '400',
  medium: '500',
  bold: '700',
  black: '900',
} as const;

/** Typeface of titles, names and buttons, bundled in assets/fonts and loaded in app/_layout.tsx. Long text keeps the phone's own font. */
export const fontFamily = {
  bold: 'BricolageGrotesque-Bold',
  black: 'BricolageGrotesque-ExtraBold',
} as const;

export const text = {
  display: { fontSize: 40, lineHeight: 48, fontFamily: fontFamily.black, letterSpacing: -1 },
  h1: { fontSize: 32, lineHeight: 39, fontFamily: fontFamily.black, letterSpacing: -0.7 },
  h2: { fontSize: 22, lineHeight: 27, fontFamily: fontFamily.black, letterSpacing: -0.3 },
  h3: { fontSize: 18, lineHeight: 23, fontFamily: fontFamily.bold, letterSpacing: -0.1 },
  /** Buttons, tabs and pills. */
  label: { fontSize: 16, lineHeight: 21, fontFamily: fontFamily.bold },
  body: { fontSize: 16, lineHeight: 22, fontWeight: font.regular },
  small: { fontSize: 14, lineHeight: 19, fontWeight: font.regular },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: font.bold, letterSpacing: 0.6 },
} as const;
