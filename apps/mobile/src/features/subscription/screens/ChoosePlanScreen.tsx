import type { Subscription } from '@lebre/shared';
import { Redirect, router } from 'expo-router';
import { ArrowRight, CalendarCheck, Check, CreditCard, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Badge, Button, ErrorState, Header, Loading, Screen, Sticker } from '@/components';
import { border, colors, spacing } from '@/theme';
import { useSubscription } from '../api';
import { paymentsOffered } from '../availability';
import { shortDate } from '../dates';

type Choice = 'free' | 'card';

/**
 * "Escolha seu plano", right after "Continuar como profissional": free until the last free day, or the card registered
 * now and first charged on the day after it. Free is how every new professional already is, so choosing it sends nothing
 * to the API, and the card can be registered later in Perfil > Assinatura. Either way the identity verification is next.
 *
 * With nothing to choose (published iPhone app, free period over, already paying), the payment screen takes over.
 */
export function ChoosePlanScreen() {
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
  if (!paymentsOffered || !free || s.billingMethod || !s.methods.includes('CARD')) return <Redirect href="/pro/payment?from=signup" />;
  return <Plans subscription={s} />;
}

function Plans({ subscription: s }: { subscription: Subscription }) {
  const [choice, setChoice] = useState<Choice>('free');
  const lastDay = shortDate(s.trialEndsAt, -1);
  const firstCharge = shortDate(s.trialEndsAt);

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.md }}>
          <Button
            label={choice === 'free' ? 'Continuar grátis' : 'Cadastrar meu cartão'}
            icon={choice === 'free' ? ArrowRight : CreditCard}
            onPress={() => (choice === 'free' ? router.replace('/pro/verification?from=signup') : router.push('/pro/payment?from=signup'))}
          />
          <AppText variant="small" color={colors.muted} center>
            Dá para mudar do grátis para o cartão quando quiser, em Perfil › Assinatura.
          </AppText>
        </View>
      }
    >
      <Header title="Escolha seu plano" back={false} />
      <AppText color={colors.muted}>Nos dois, você usa o Lebre de graça até {lastDay}. A diferença é o que acontece depois.</AppText>
      <View style={{ gap: spacing.lg }} accessibilityRole="radiogroup">
        <PlanCard
          selected={choice === 'free'}
          onPress={() => setChoice('free')}
          icon={CalendarCheck}
          title="Gratuito"
          price="R$ 0"
          detail={`até ${lastDay}`}
          points={['Não precisa de cartão', `Depois de ${lastDay}, sem assinatura, você para de receber pedidos e de aparecer nas buscas`]}
        />
        <PlanCard
          selected={choice === 'card'}
          onPress={() => setChoice('card')}
          icon={CreditCard}
          title="Com cartão"
          price={`R$ ${s.price ?? '–'}/mês`}
          detail={`a partir de ${firstCharge}`}
          badge="Nada é cobrado hoje"
          points={[
            `Primeira cobrança só em ${firstCharge}, depois uma por mês`,
            'Só cobramos depois que sua identidade for aprovada',
            'Você continua recebendo pedidos sem parar',
            'Cancele quando quiser',
          ]}
        />
      </View>
    </Screen>
  );
}

interface PlanCardProps {
  selected: boolean;
  onPress: () => void;
  icon: LucideIcon;
  title: string;
  price: string;
  detail: string;
  badge?: string;
  points: string[];
}

function PlanCard({ selected, onPress, icon: Icon, title, price, detail, badge, points }: PlanCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}. ${price} ${detail}. ${points.join('. ')}`}
    >
      <Sticker color={selected ? colors.yellow : colors.white} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon size={24} color={colors.ink} strokeWidth={2.5} />
          <AppText variant="h3" style={{ flex: 1 }}>
            {title}
          </AppText>
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              borderWidth: border.width,
              borderColor: colors.ink,
              backgroundColor: selected ? colors.ink : colors.white,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {selected && <Check size={16} color={colors.yellow} strokeWidth={3.5} />}
          </View>
        </View>
        <View>
          <AppText variant="h1">{price}</AppText>
          <AppText style={{ fontWeight: '800' }}>{detail}</AppText>
        </View>
        {badge && <Badge label={badge} color={colors.category.mint} />}
        {points.map((point) => (
          <View key={point} style={{ flexDirection: 'row', gap: spacing.sm }}>
            <AppText>•</AppText>
            <AppText style={{ flex: 1 }}>{point}</AppText>
          </View>
        ))}
      </Sticker>
    </Pressable>
  );
}
