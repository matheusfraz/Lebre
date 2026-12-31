import { BOOKING_CAP, type Plan, type Subscription } from '@lebre/shared';
import { router } from 'expo-router';
import { Check, CreditCard, QrCode } from 'lucide-react-native';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Badge, Button, ErrorState, Header, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { colors, spacing } from '@/theme';
import { paymentsOffered } from '../availability';
import { useCancelSubscription, useChangePlan, useSubscription } from '../api';
import { SubscriptionOptions } from '../components/SubscriptionOptions';
import { dayMonth, lastFreeDay, shortDate, startOfDay } from '../dates';

const STATUS = {
  TRIAL: { label: 'Período grátis', color: colors.category.mint },
  ACTIVE: { label: 'Ativa', color: colors.category.mint },
  OVERDUE: { label: 'Pagamento atrasado', color: colors.category.coral },
  CANCELLED: { label: 'Cancelada', color: colors.category.white },
  PREPAID: { label: 'Ativa', color: colors.category.mint },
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
  if (s.status === 'ACTIVE' && s.nextChargeAt && startOfDay(s.nextChargeAt) > Date.now())
    return `Nada mais será cobrado. Você recebe pedidos até ${shortDate(s.nextChargeAt, -1)}, o último dia já pago, e pode concluir depois os que pegar até lá.`;
  if (s.chargeOnHold) return 'Nada será cobrado. Para receber pedidos depois de aprovado, escolha de novo como pagar.';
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
  // Cancelled with a month already paid, or 30 days bought: working until the last day, the one before `accessUntil`.
  const paidUntil =
    (s.status === 'CANCELLED' || (s.status === 'PREPAID' && !s.store.current?.renews)) &&
    s.accessUntil &&
    new Date(s.accessUntil).getTime() > Date.now()
      ? s.accessUntil
      : null;
  // Card registered before the approval: no day to be charged yet.
  const waiting = s.chargeOnHold && !free;
  // Neither card nor Pix in the app, or already bought there: the subscription is the store's.
  const byStore =
    s.status === 'PREPAID' || !!s.store.current || s.store.pending || (!s.billingMethod && (!paymentsOffered || s.methods.length === 0));
  const trialOver = s.status === 'TRIAL' && !free && !s.billingMethod;
  const ended = trialOver || (s.status === 'CANCELLED' && !paidUntil);

  // A plan without a price cannot be chosen yet.
  const plans = PLANS.filter((p) => p.plan === s.plan || s.plans.includes(p.plan));

  const confirmCancel = () =>
    Alert.alert('Cancelar assinatura?', cancelSummary(s, free), [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Cancelar assinatura', style: 'destructive', onPress: () => cancel.mutate() },
    ]);

  return (
    <Screen>
      <Header title="Assinatura" />
      <Sticker color={colors.purple} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <Badge label={ended ? 'Encerrada' : waiting ? 'Aguardando aprovação' : status.label} color={status.color} />
        <AppText variant="h2" color={colors.white}>
          {free
            ? `Grátis até ${lastFreeDay(s.trialEndsAt)}`
            : paidUntil
              ? `Ativo até ${shortDate(paidUntil, -1)}`
              : ended
                ? trialOver
                  ? 'Seu período grátis acabou'
                  : 'Sua assinatura acabou'
                : `Plano ${s.plan === 'PLUS' ? 'Plus' : 'Padrão'}`}
        </AppText>
        <AppText color={colors.purpleSoft}>
          {free && byStore
            ? 'Sem cartão e sem cobrança automática. Quando acabar, você decide se quer assinar.'
            : free
              ? `Depois, R$ ${s.price ?? '–'}/mês. ${s.chargeOnHold ? 'A cobrança só começa depois que sua identidade for aprovada.' : 'Avisamos 7 dias antes da primeira cobrança.'}`
              : waiting
                ? 'Nada é cobrado antes de sua identidade ser aprovada.'
                : paidUntil
                  ? 'Você recebe pedidos até esse dia, e nada mais será cobrado. O que pegar até lá, pode concluir depois.'
                  : ended
                    ? 'Você não recebe pedidos novos. Seus serviços marcados, conversas e avaliações continuam.'
                    : s.nextChargeAt
                      ? `Próxima cobrança: ${shortDate(s.nextChargeAt)}`
                      : 'O cliente paga você direto. O Lebre cobra só a assinatura.'}
        </AppText>
      </Sticker>

      <SectionHeader
        title={
          byStore
            ? free
              ? 'Depois do período grátis'
              : s.store.current?.renews
                ? 'Pagamento'
                : paidUntil
                  ? 'Continuar depois'
                  : 'Assinar'
            : 'Pagamento'
        }
      />
      {s.card ? (
        <Sticker contentStyle={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <CreditCard size={24} color={colors.ink} strokeWidth={2.5} />
          <View style={{ flex: 1 }}>
            <AppText style={{ fontWeight: '800' }}>
              {brand} •••• {s.card.last4 ?? ''}
            </AppText>
            {s.chargeOnHold && (
              <AppText variant="small" color={colors.muted}>
                Primeira cobrança só depois da aprovação
              </AppText>
            )}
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
      ) : byStore ? (
        <SubscriptionOptions subscription={s} />
      ) : (
        <View style={{ gap: spacing.sm }}>
          <AppText color={colors.muted}>
            {free
              ? 'Escolha agora como pagar e não se preocupe quando o período grátis acabar. Nada é cobrado antes.'
              : paidUntil
                ? `Mudou de ideia? Reative sem pagar nada agora: a próxima cobrança é só em ${shortDate(paidUntil)}.`
                : 'Escolha como pagar para voltar a receber pedidos.'}
          </AppText>
          <Button
            label={paidUntil ? 'Reativar assinatura' : ended ? 'Assinar de novo' : 'Escolher como pagar'}
            icon={CreditCard}
            onPress={() => router.push('/pro/payment')}
          />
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
          {s.card && paymentsOffered && s.methods.includes('CARD') && (
            <Button label="Trocar cartão" icon={CreditCard} variant="outline" onPress={() => router.push('/pro/payment?change=card')} />
          )}
          <Button label="Cancelar assinatura" variant="danger" loading={cancel.isPending} onPress={confirmCancel} />
          {cancel.error && <AppText color={colors.danger}>Não foi possível cancelar agora. Tente de novo em instantes.</AppText>}
        </View>
      )}

      <SectionHeader title={plans.length > 1 ? 'Planos' : 'Seu plano'} />
      {plans.map((p) => {
        const current = s.plan === p.plan;
        // Cancelled: the plan is no longer "theirs", and changing it waits for the subscription to be back.
        const badge =
          !current || ended
            ? null
            : paidUntil
              ? `Ativo até ${dayMonth(paidUntil, -1)}`
              : free && !s.billingMethod
                ? `Grátis até ${dayMonth(s.trialEndsAt, -1)}`
                : 'Seu plano';
        const locked = current || !!paidUntil;
        return (
          <Pressable
            key={p.plan}
            onPress={() => !locked && change.mutate(p.plan)}
            disabled={locked || change.isPending}
            accessibilityRole="button"
            accessibilityState={{ selected: current }}
          >
            <Sticker color={badge ? colors.yellowSoft : colors.white} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <AppText variant="h2" style={{ flex: 1 }}>
                  {p.title}
                </AppText>
                {badge ? (
                  <Badge label={badge} color={colors.yellow} />
                ) : locked ? null : (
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
