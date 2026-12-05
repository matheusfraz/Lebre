/**
 * Lebre visual language (from the first concept screens): brand purple and yellow,
 * thick black outlines, solid offset shadows and a soft lavender grid background.
 */
export const colors = {
  purple: '#6C47F5',
  purpleDark: '#5433D6',
  purpleSoft: '#EDE8FF',
  lavender: '#F4F1FF',
  gridLine: '#E4DDFF',
  yellow: '#FFD23F',
  yellowSoft: '#FFF6D6',
  ink: '#111114',
  text: '#16161D',
  muted: '#5E5C70',
  subtle: '#9A97AE',
  white: '#FFFFFF',
  danger: '#C8312B',
  success: '#1E9E5A',
  successSoft: '#C9F3DA',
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

/** Offset of the solid "sticker" shadow under cards and buttons. */
export const shadowOffset = 5;

export const font = {
  regular: '400',
  medium: '500',
  bold: '700',
  black: '900',
} as const;

export const text = {
  display: { fontSize: 40, lineHeight: 44, fontWeight: font.black, letterSpacing: -1 },
  h1: { fontSize: 30, lineHeight: 34, fontWeight: font.black, letterSpacing: -0.6 },
  h2: { fontSize: 22, lineHeight: 27, fontWeight: font.black, letterSpacing: -0.3 },
  h3: { fontSize: 18, lineHeight: 23, fontWeight: font.bold },
  body: { fontSize: 16, lineHeight: 22, fontWeight: font.regular },
  small: { fontSize: 14, lineHeight: 19, fontWeight: font.regular },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: font.bold, letterSpacing: 0.6 },
} as const;
