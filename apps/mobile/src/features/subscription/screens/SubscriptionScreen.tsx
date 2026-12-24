import { BOOKING_CAP, type Plan, type Subscription } from '@lebre/shared';
import { router } from 'expo-router';
import { Check, CreditCard, QrCode } from 'lucide-react-native';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Badge, Button, ErrorState, Header, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { colors, spacing } from '@/theme';
import { paymentsOffered } from '../availability';
import { useCancelSubscription, useChangePlan, useSubscription } from '../api';
import { lastFreeDay, shortDate } from '../dates';

const STATUS = {
  TRIAL: { label: 'Período grátis', color: colors.category.mint },
  ACTIVE: { label: 'Ativa', color: colors.category.mint },
  OVERDUE: { label: 'Pagamento atrasado', color: colors.category.coral },
  CANCELLED: { label: 'Cancelada', color: colors.category.white },
  AWAITING_PAYMENT: { label: 'Esperando o Pix', color: colors.category.coral },
} as const;

const PLANS: { plan: Plan; title: string; perks: string[] }[] = [
  {
    plan: 'STANDARD',
    title: 'Padrão',
    perks: [`Até ${BOOKING_CAP.STANDARD} serviços ao mesmo tempo`, 'Pedidos da sua região', 'Sem comissão por serviço'],
  },
  {
    plan: 'PLUS',
    title: 'Plus',
    perks: [`Até ${BOOKING_CAP.PLUS} serviços ao mesmo tempo`, 'Para quem tem equipe', 'Sem comissão por serviço'],
  },
];

/** What happens when the subscription is cancelled now, as the API does it (subscriptions.service `cancel`). */
function cancelSummary(s: Subscription, free: boolean): string {
  if (free)
    return `Nada será cobrado. Você continua grátis até ${lastFreeDay(s.trialEndsAt)}; depois, para continuar recebendo pedidos, escolha de novo como pagar.`;
  if (s.status === 'ACTIVE' && s.nextChargeAt && new Date(s.nextChargeAt).getTime() > Date.now())
    return `A próxima cobrança não acontece. Você continua recebendo pedidos até ${shortDate(s.nextChargeAt)}, o fim do mês já pago.`;
  return 'Nada mais será cobrado, e você para de receber pedidos novos agora. Os serviços já agendados continuam.';
}

export function SubscriptionScreen() {
  const sub = useSubscription(true);
  const change = useChangePlan();
  const cancel = useCancelSubscription();

  if (sub.isLoading)
    return (
      <Screen>
        <Header />
        <Loading />
      </Screen>
    );
  if (sub.error || !sub.data)
    return (
      <Screen>
        <Header />
        <ErrorState error={sub.error} onRetry={() => sub.refetch()} />
      </Screen>
    );

  const s = sub.data;
  const status = STATUS[s.status];
  const free = s.status === 'TRIAL' && new Date(s.trialEndsAt).getTime() > Date.now();
  const brand = s.card?.brand ? s.card.brand.charAt(0) + s.card.brand.slice(1).toLowerCase() : 'Cartão';
  // The other way to pay, when it is offered on this phone.
  const other = paymentsOffered ? s.methods.find((method) => method !== s.billingMethod) : undefined;
  // Cancelled with a month already paid: still working until it ends.
  const paidUntil = s.status === 'CANCELLED' && s.accessUntil && new Date(s.accessUntil).getTime() > Date.now() ? s.accessUntil : null;

  const confirmCancel = () =>
    Alert.alert('Cancelar assinatura?', cancelSummary(s, free), [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Cancelar assinatura', style: 'destructive', onPress: () => cancel.mutate() },
    ]);

  return (
    <Screen>
      <Header title="Assinatura" />
      <Sticker color={colors.purple} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <Badge label={status.label} color={status.color} />
        <AppText variant="h2" color={colors.white}>
          {free ? `Grátis até ${lastFreeDay(s.trialEndsAt)}` : `Plano ${s.plan === 'PLUS' ? 'Plus' : 'Padrão'}`}
        </AppText>
        <AppText color={colors.purpleSoft}>
          {free
            ? `Depois, R$ ${s.price ?? '–'}/mês. Avisamos 7 dias antes da primeira cobrança.`
            : paidUntil
              ? `Cancelada. Você recebe pedidos até ${shortDate(paidUntil)} e nada mais será cobrado.`
              : s.nextChargeAt
                ? `Próxima cobrança: ${shortDate(s.nextChargeAt)}`
                : 'O cliente paga você direto. O Lebre cobra só a assinatura.'}
        </AppText>
      </Sticker>

      <SectionHeader title="Pagamento" />
      {s.card ? (
        <Sticker contentStyle={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <CreditCard size={24} color={colors.ink} strokeWidth={2.5} />
          <View style={{ flex: 1 }}>
            <AppText style={{ fontWeight: '800' }}>
              {brand} •••• {s.card.last4 ?? ''}
            </AppText>
            {s.nextChargeAt && (
              <AppText variant="small" color={colors.muted}>
                {free ? 'Primeira cobrança' : 'Próxima cobrança'} em {shortDate(s.nextChargeAt)}
              </AppText>
            )}
          </View>
        </Sticker>
      ) : s.pix ? (
        <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <QrCode size={24} color={colors.ink} strokeWidth={2.5} />
            <View style={{ flex: 1 }}>
              <AppText style={{ fontWeight: '800' }}>Pix</AppText>
              <AppText variant="small" color={s.pix.overdue ? colors.danger : colors.muted}>
                {s.pix.overdue ? 'Venceu' : 'Vence'} em {shortDate(s.pix.dueDate)}
                {s.pix.open ? '' : `. O código aparece em ${shortDate(s.pix.opensAt)}`}
              </AppText>
            </View>
          </View>
          {s.pix.open && paymentsOffered && <Button label="Pagar com Pix" icon={QrCode} onPress={() => router.push('/pro/pix')} />}
        </Sticker>
      ) : !paymentsOffered || s.methods.length === 0 ? (
        <AppText color={colors.muted}>
          {free
            ? `Você não precisa pagar nada agora. Antes de ${shortDate(s.trialEndsAt, -1)} avisamos você sobre como continuar.`
            : 'Fale com o suporte do Lebre para reativar sua assinatura.'}
        </AppText>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <AppText color={colors.muted}>
            {free
              ? 'Escolha agora como pagar e não se preocupe quando o período grátis acabar. Nada é cobrado antes.'
              : paidUntil
                ? `Escolha como pagar para continuar depois de ${shortDate(paidUntil)}. A primeira cobrança só vem nessa data.`
                : 'Escolha como pagar para voltar a receber pedidos.'}
          </AppText>
          <Button label="Escolher como pagar" icon={CreditCard} onPress={() => router.push('/pro/payment')} />
        </View>
      )}

      {s.billingMethod && (
        <View style={{ gap: spacing.sm }}>
          {other && (
            <Button
              label={other === 'PIX' ? 'Trocar para Pix' : 'Trocar para cartão'}
              icon={other === 'PIX' ? QrCode : CreditCard}
              variant="outline"
              onPress={() => router.push('/pro/payment?change=1')}
            />
          )}
          <Button label="Cancelar assinatura" variant="danger" loading={cancel.isPending} onPress={confirmCancel} />
          {cancel.error && <AppText color={colors.danger}>Não foi possível cancelar agora. Tente de novo em instantes.</AppText>}
        </View>
      )}

      <SectionHeader title="Planos" />
      {PLANS.map((p) => {
        const current = s.plan === p.plan;
        return (
          <Pressable
            key={p.plan}
            onPress={() => !current && change.mutate(p.plan)}
            disabled={current || change.isPending}
            accessibilityRole="button"
            accessibilityState={{ selected: current }}
          >
            <Sticker color={current ? colors.yellowSoft : colors.white} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <AppText variant="h2">{p.title}</AppText>
                {current ? (
                  <Badge label="Seu plano" color={colors.yellow} />
                ) : (
                  <AppText color={colors.purple} style={{ fontWeight: '800' }}>
                    Trocar
                  </AppText>
                )}
              </View>
              {p.perks.map((perk) => (
                <View key={perk} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                  <Check size={18} color={colors.success} strokeWidth={3} />
                  <AppText>{perk}</AppText>
                </View>
              ))}
            </Sticker>
          </Pressable>
        );
      })}
      {change.error && <AppText color={colors.danger}>{change.error.message}</AppText>}
    </Screen>
  );
}
