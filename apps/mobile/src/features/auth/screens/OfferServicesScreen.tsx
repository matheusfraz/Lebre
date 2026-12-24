import { FREE_UNTIL_LABEL, SUBSCRIPTION_PRICE_STANDARD } from '@lebre/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Briefcase, HandCoins, MapPin, Percent } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Button, Screen, Sticker } from '@/components';
import { colors, radius, spacing } from '@/theme';
import { useSession } from '../session';

const PERKS = [
  { icon: MapPin, text: 'Pedidos de clientes perto de você' },
  { icon: Percent, text: 'Sem comissão: o cliente paga direto para você' },
  { icon: HandCoins, text: `Grátis até ${FREE_UNTIL_LABEL}, depois R$ ${SUBSCRIPTION_PRICE_STANDARD}/mês` },
];

/**
 * End of the sign-up: everyone is a client, and here they can also start working. Optional:
 * "Agora não" opens the app, and "Quero trabalhar no Lebre" stays in the profile for later.
 */
export function OfferServicesScreen() {
  const { me } = useSession();
  const name = me?.name?.split(' ')[0];

  return (
    <Screen
      edges={['top']}
      footer={
        <View style={{ gap: spacing.md }}>
          <Button label="Sim, quero oferecer serviços" icon={Briefcase} variant="secondary" onPress={() => router.replace('/pro/become')} />
          <Button label="Agora não" variant="outline" onPress={() => router.replace('/home')} />
        </View>
      }
    >
      <View style={{ alignItems: 'center', gap: spacing.lg, paddingTop: spacing.lg }}>
        <Sticker color={colors.purple} rounded={radius.xl} contentStyle={{ padding: spacing.lg, alignItems: 'center', width: 220 }}>
          <Image source={require('../../../../assets/images/mascot.png')} style={{ width: 170, height: 127 }} contentFit="contain" />
        </Sticker>
        <AppText variant="small" color={colors.muted} center>
          {name ? `Tudo pronto, ${name}!` : 'Tudo pronto!'}
        </AppText>
        <AppText variant="h1" center>
          Você também oferece serviços?
        </AppText>
        <AppText color={colors.muted} center style={{ alignSelf: 'center', maxWidth: 320 }}>
          Eletricista, diarista, professor, esteticista... Crie seu perfil de profissional e receba pedidos pelo Lebre.
        </AppText>
      </View>
      <View style={{ gap: spacing.sm }}>
        {PERKS.map(({ icon: Icon, text }) => (
          <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                borderWidth: 2,
                borderColor: colors.ink,
                backgroundColor: colors.yellow,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon size={18} color={colors.ink} strokeWidth={2.5} />
            </View>
            <AppText style={{ fontWeight: '700', flex: 1 }}>{text}</AppText>
          </View>
        ))}
      </View>
      <AppText variant="small" color={colors.muted} center>
        Você pode fazer isso depois no Perfil, em "Quero trabalhar no Lebre".
      </AppText>
    </Screen>
  );
}
