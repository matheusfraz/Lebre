import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { ArrowRight, BellRing, CreditCard, HandCoins, Send, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Badge, Button, ErrorState, Header, Loading, Screen, Sticker } from '@/components';
import { colors, radius, spacing } from '@/theme';
import { useSubscription } from '../api';
import { lastFreeDay } from '../dates';

/**
 * "Você ganhou acesso gratuito", right after the professional profile is created: free until the last free day, without
 * a card. Every new professional already is in the free period, so nothing is sent; the identity verification is next.
 * Free period over, or already paying: the payment screen takes over.
 */
export function FreeAccessScreen() {
  const sub = useSubscription(true);
  if (sub.isLoading)
    return (
      <Screen>
        <Header back={false} />
        <Loading />
      </Screen>
    );
  if (sub.error || !sub.data)
    return (
      <Screen>
        <Header back={false} />
        <ErrorState error={sub.error} onRetry={() => sub.refetch()} />
      </Screen>
    );
  const s = sub.data;
  const free = s.status === 'TRIAL' && new Date(s.trialEndsAt).getTime() > Date.now();
  if (!free || s.billingMethod) return <Redirect href="/pro/payment?from=signup" />;

  const perks: { icon: LucideIcon; text: string }[] = [
    { icon: Send, text: 'Receba pedidos e envie orçamentos sem pagar nada' },
    { icon: CreditCard, text: 'Sem cartão e sem cobrança automática' },
    { icon: HandCoins, text: 'Sem comissão: o cliente paga direto para você' },
    { icon: BellRing, text: `Avisamos antes de acabar. Aí você decide se quer assinar por R$ ${s.price ?? '–'}` },
  ];

  return (
    <Screen
      edges={['top']}
      footer={<Button label="Continuar" icon={ArrowRight} onPress={() => router.replace('/pro/verification?from=signup')} />}
    >
      <View style={{ alignItems: 'center', gap: spacing.lg, paddingTop: spacing.lg }}>
        <Sticker color={colors.purple} rounded={radius.xl} contentStyle={{ padding: spacing.lg, alignItems: 'center', width: 220 }}>
          <Image source={require('../../../../assets/images/mascot.png')} style={{ width: 170, height: 127 }} contentFit="contain" />
        </Sticker>
        <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
          <Badge label="Presente do Lebre" uppercase />
        </View>
        <AppText variant="h1" center>
          Você ganhou acesso gratuito como profissional!
        </AppText>
      </View>
      <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, alignItems: 'center' }}>
        <AppText variant="small">Grátis até</AppText>
        <AppText variant="h2" center>
          {lastFreeDay(s.trialEndsAt)}
        </AppText>
      </Sticker>
      <View style={{ gap: spacing.md }}>
        {perks.map(({ icon: Icon, text }) => (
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
        Agora só falta verificar sua identidade para aparecer para os clientes.
      </AppText>
    </Screen>
  );
}
