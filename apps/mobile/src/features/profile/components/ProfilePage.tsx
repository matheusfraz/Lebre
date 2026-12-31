import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { IconButton, TabPage } from '@/components';
import { spacing } from '@/theme';

/** How much of the `ProfileCard` goes over the colored top, on every profile. */
export const PROFILE_OVERLAP = 48;
/** Size of the buttons at the top: four of them and the title fit on the narrowest phones. */
export const PROFILE_BUTTON = 38;

interface ProfilePageProps {
  /** Buttons at the end of the title line (favorite, chat, menu). */
  actions?: ReactNode;
  footer?: ReactNode;
  /** The `ProfileHeader`. Without it (loading, or a profile that does not open) no card goes over the edge of the top. */
  header?: ReactNode;
  children: ReactNode;
}

/** Frame of the profile of someone else: the same page as the Perfil tab, with a back button and what can be done there. */
export function ProfilePage({ actions, footer, header, children }: ProfilePageProps) {
  return (
    <TabPage
      page="profile"
      title="Perfil"
      hare={false}
      tabBar={false}
      overlap={header ? PROFILE_OVERLAP : 0}
      below={header}
      footer={footer}
      start={
        <IconButton
          size={PROFILE_BUTTON}
          icon={ArrowLeft}
          label="Voltar"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      }
      action={actions && <View style={{ flexDirection: 'row', gap: spacing.sm }}>{actions}</View>}
    >
      {children}
    </TabPage>
  );
}
