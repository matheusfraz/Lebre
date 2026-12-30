import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { CircleHelp, LogOut, Mail } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, useWindowDimensions, View } from 'react-native';
import { AppText, Button, IconTile, Screen, Sticker } from '@/components';
import { GridBackground } from '@/components/GridBackground';
import { useSession } from '@/features/auth/session';
import { border, colors, spacing } from '@/theme';

const TOP = colors.category.coral;
/** How much of the card with the reason goes over the colored top. */
const OVERLAP = 64;
/** The picture on a 390 pt wide phone; smaller phones shrink it. */
const HARE = { width: 160, height: 183 };

/** Below this height the buttons scroll with the rest: pinned to the bottom they would cover half of it. */
const SHORT = 700;

/** The only screen of a banned account: why, who to write to, and the way out. */
export function BannedScreen({ reason, supportEmail }: { reason?: string; supportEmail: string }) {
  const { me, signOut } = useSession();
  const [leaving, setLeaving] = useState(false);
  const { width, height } = useWindowDimensions();
  const scale = Math.min(1, width / 390);
  // On a phone without an e-mail app nothing opens: the address is on the screen, to copy.
  const write = () => {
    const subject = encodeURIComponent('Minha conta do Lebre');
    void Linking.openURL(`mailto:${supportEmail}?subject=${subject}`).catch(() => undefined);
  };
  const leave = () => {
    setLeaving(true);
    void signOut();
  };

  const buttons = (
    <View style={{ gap: spacing.md }}>
      <Button label="Escrever para o suporte" icon={Mail} onPress={write} />
      <Button label="Sair da conta" icon={LogOut} variant="outline" onPress={leave} loading={leaving} />
    </View>
  );

  return (
    <Screen
      topColor={TOP}
      hero={
        <View style={{ backgroundColor: TOP, borderBottomWidth: border.width, borderColor: border.color, overflow: 'hidden' }}>
          <GridBackground color={TOP} line="#FFCDBE" />
          <View style={{ paddingTop: spacing.xxl, paddingBottom: OVERLAP, paddingLeft: spacing.xl, paddingRight: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
              <View style={{ flex: 1, gap: spacing.sm, paddingBottom: spacing.xl }}>
                {/* Beside the picture: bigger letters than this would break "banida" in two. */}
                <AppText
                  variant="display"
                  accessibilityRole="header"
                  maxFontSizeMultiplier={1}
                  style={{ fontSize: 39 * scale, lineHeight: 42 * scale }}
                >
                  Sua conta foi banida
                </AppText>
                <AppText variant="small" maxFontSizeMultiplier={1.3}>
                  Você não pode mais{'\n'}usar o Lebre{me?.professional ? '. A cobrança da sua assinatura foi cancelada' : ''}.
                </AppText>
              </View>
              <Image
                source={require('../../../../assets/images/hare-crying.png')}
                style={{ width: HARE.width * scale, height: HARE.height * scale }}
                contentFit="contain"
                accessible={false}
              />
            </View>
          </View>
        </View>
      }
      contentStyle={{ paddingTop: reason ? 0 : spacing.xl, gap: spacing.xl }}
      footer={height < SHORT ? undefined : buttons}
    >
      <StatusBar style="dark" />
      {!!reason && (
        <Sticker style={{ marginTop: -OVERLAP }} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="small" color={colors.muted} style={{ fontWeight: '700' }}>
            Motivo
          </AppText>
          <AppText variant="h2">{reason}</AppText>
        </Sticker>
      )}
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <IconTile icon={CircleHelp} color={colors.purpleLight} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <AppText variant="h3">Acha que foi um engano?</AppText>
          <AppText color={colors.muted}>Escreva para o suporte com o e-mail da sua conta:</AppText>
          <AppText selectable style={{ fontWeight: '700' }}>
            {supportEmail}
          </AppText>
        </View>
      </View>
      {height < SHORT && buttons}
    </Screen>
  );
}
