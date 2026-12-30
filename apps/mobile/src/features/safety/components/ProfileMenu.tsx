import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Ban, Flag, Link2, MoreHorizontal, Share2, ShieldCheck, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Modal, Pressable, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, IconButton } from '@/components';
import { PROFILE_BUTTON } from '@/features/profile/components/ProfilePage';
import { colors, radius, spacing } from '@/theme';
import { useBlockActions } from '../hooks/useBlockActions';
import { profileLink } from '../profileLink';

export interface MenuPerson {
  id: string;
  name: string | null;
  /** Which profile screen the shared link opens. */
  kind: 'professional' | 'user';
  /** For the shared text: "Ana, eletricista em Leopoldina". */
  category?: string | null;
  city?: string | null;
  blockedByMe: boolean;
}

interface ProfileMenuProps {
  person: MenuPerson;
  /** My own profile: only sharing, nothing to report or block. */
  self?: boolean;
}

function shareText(p: MenuPerson, link: string): string {
  const name = p.name ?? 'este perfil';
  if (p.kind === 'professional') {
    const what = [p.category?.toLowerCase(), p.city && `em ${p.city}`].filter(Boolean).join(' ');
    return `Conheça ${name}${what ? `, ${what}` : ''}, no Lebre: ${link}`;
  }
  return `Perfil de ${name} no Lebre: ${link}`;
}

/**
 * The "⋯" button of a profile and its sheet: share the profile (WhatsApp and the rest of the share sheet),
 * copy its link and, apart at the bottom in red, report and block (or unblock, when I blocked them).
 */
export function ProfileMenu({ person, self }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const { confirmBlock, confirmUnblock } = useBlockActions();
  const link = profileLink(person.kind, person.id);
  const close = () => setOpen(false);
  // The sheet closes first: an alert or the share sheet over a closing modal does not show on iOS.
  const afterClose = (action: () => void | Promise<void>) => {
    close();
    setTimeout(() => void action(), 350);
  };

  const share = () => afterClose(() => void Share.share({ message: shareText(person, link) }).catch(() => undefined));

  const copy = () =>
    afterClose(async () => {
      await Clipboard.setStringAsync(link);
      Alert.alert('Link copiado', 'Cole onde quiser para mostrar este perfil.');
    });

  function report() {
    close();
    router.push({ pathname: '/report/[id]', params: { id: person.id, name: person.name ?? '' } });
  }

  const toggleBlock = () => afterClose(() => (person.blockedByMe ? confirmUnblock(person) : confirmBlock(person)));

  return (
    <>
      <IconButton round size={PROFILE_BUTTON} icon={MoreHorizontal} label="Mais opções" onPress={() => setOpen(true)} />
      <Modal visible={open} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable
            onPress={close}
            style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(17,17,20,0.55)' }]}
            accessibilityLabel="Fechar"
          />
          <SafeAreaView
            edges={['bottom']}
            style={{
              backgroundColor: colors.lavender,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              borderWidth: 2.5,
              borderBottomWidth: 0,
              borderColor: colors.ink,
              width: '100%',
              maxWidth: 720,
              alignSelf: 'center',
              padding: spacing.lg,
              gap: spacing.md,
            }}
          >
            <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.ink, opacity: 0.25 }} />
            <View style={groupStyle}>
              <MenuRow first icon={Share2} label="Compartilhar perfil" onPress={share} />
              <MenuRow icon={Link2} label="Copiar link do perfil" onPress={copy} />
            </View>
            {!self && (
              <View style={groupStyle}>
                <MenuRow first icon={Flag} label="Denunciar" danger onPress={report} />
                {person.blockedByMe ? (
                  <MenuRow icon={ShieldCheck} label="Desbloquear" onPress={toggleBlock} />
                ) : (
                  <MenuRow icon={Ban} label="Bloquear" danger onPress={toggleBlock} />
                )}
              </View>
            )}
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

const groupStyle = {
  backgroundColor: colors.white,
  borderWidth: 2.5,
  borderColor: colors.ink,
  borderRadius: radius.lg,
  overflow: 'hidden',
} as const;

function MenuRow({
  icon: Icon,
  label,
  onPress,
  danger,
  first,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  danger?: boolean;
  first?: boolean;
}) {
  const tint = danger ? colors.danger : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.lg,
        paddingHorizontal: spacing.lg,
        borderTopWidth: first ? 0 : 2,
        borderColor: colors.gridLine,
        backgroundColor: pressed ? colors.lavender : 'transparent',
      })}
    >
      <Icon size={22} color={tint} strokeWidth={2.5} />
      <AppText variant="h3" color={tint}>
        {label}
      </AppText>
    </Pressable>
  );
}
