import { colors } from './tokens';

export type PageName = 'home' | 'orders' | 'work' | 'chats' | 'profile' | 'leaving';

interface PageStyle {
  /** Background of the top of the page, behind the status bar too. */
  color: string;
  /** Text and icons over that color. */
  onColor: string;
  gridLine: string;
  /** Clock and battery of the phone: light over purple, dark over the pastel colors. */
  statusBar: 'light' | 'dark';
}

const onPurple = { color: colors.purple, onColor: colors.white, gridLine: '#7F5FF7', statusBar: 'light' } as const;

/** The color of the top of each main tab, and of the pages made like one. */
export const pageStyles: Record<PageName, PageStyle> = {
  home: onPurple,
  orders: onPurple,
  work: { color: colors.yellow, onColor: colors.ink, gridLine: '#F2C636', statusBar: 'dark' },
  chats: onPurple,
  profile: onPurple,
  /** Excluir conta, which opens over the tabs. */
  leaving: { color: colors.category.coral, onColor: colors.ink, gridLine: '#F7AB94', statusBar: 'dark' },
};
