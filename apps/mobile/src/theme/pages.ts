import { colors } from './tokens';

export type PageName = 'home' | 'orders' | 'work' | 'chats' | 'profile';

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

/** The color of each main tab, the same as the hare that shows on it. */
export const pageStyles: Record<PageName, PageStyle> = {
  home: onPurple,
  orders: { color: colors.category.coral, onColor: colors.ink, gridLine: '#F3AD97', statusBar: 'dark' },
  work: { color: colors.yellow, onColor: colors.ink, gridLine: '#F2C636', statusBar: 'dark' },
  chats: { color: colors.category.mint, onColor: colors.ink, gridLine: '#ACE6C4', statusBar: 'dark' },
  profile: onPurple,
};
