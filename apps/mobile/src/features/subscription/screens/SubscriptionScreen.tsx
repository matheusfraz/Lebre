import { BOOKING_CAP, SUBSCRIPTION_PRICE_STANDARD, type Plan } from '@lebre/shared';
import { Check } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Badge, ErrorState, Header, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { useChangePlan, useSubscription } from '@/features/profile/api';
import { formatWhen } from '@/lib/format';
import { colors, spacing } from '@/theme';

const STATUS = {
  TRIAL: { label: 'Período grátis', color: colors.category.mint },
  ACTIVE: { label: 'Ativa', color: colors.category.mint },
  OVERDUE: { label: 'Pagamento atrasado', color: colors.category.coral },
  CANCELLED: { label: 'Cancelada', color: colors.category.white },
} as const;

const PLANS: { plan: Plan; title: string; perks: string[] }[] = [
  { plan: 'STANDARD', title: 'Padrão', perks: [`Até ${BOOKING_CAP.STANDARD} serviços ao mesmo tempo`, 'Pedidos da sua região', 'Sem comissão por serviço'] },
  { plan: 'PLUS', title: 'Plus', perks: [`Até ${BOOKING_CAP.PLUS} serviços ao mesmo tempo`, 'Para quem tem equipe', 'Sem comissão por serviço'] },
];

export function SubscriptionScreen() {
  const sub = useSubscription(true);
  const change = useChangePlan();

  if (sub.isLoading) return <Screen><Header /><Loading /></Screen>;
  if (sub.error || !sub.data) return <Screen><Header /><ErrorState error={sub.error} onRetry={() => sub.refetch()} /></Screen>;

  const s = sub.data;
  const status = STATUS[s.status];
  const trialDays = Math.max(0, Math.ceil((new Date(s.trialEndsAt).getTime() - Date.now()) / 86_400_000));

  return (
    <Screen>
      <Header title="Assinatura" />
      <Sticker color={colors.purple} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <Badge label={status.label} color={status.color} />
        <AppText variant="h2" color={colors.white}>
          {s.status === 'TRIAL' ? `${trialDays} dias grátis restantes` : `Plano ${s.plan === 'PLUS' ? 'Plus' : 'Padrão'}`}
        </AppText>
        <AppText color={colors.purpleSoft}>
          {s.status === 'TRIAL'
            ? `Depois, R$ ${SUBSCRIPTION_PRICE_STANDARD}/mês. Avisamos 7 dias antes.`
            : s.nextChargeAt
              ? `Próxima cobrança: ${formatWhen(s.nextChargeAt)}`
              : 'O cliente paga você direto. O Lebre cobra só a assinatura.'}
        </AppText>
      </Sticker>

      <SectionHeader title="Planos" />
      {PLANS.map((p) => {
        const current = s.plan === p.plan;
        return (
          <Pressable key={p.plan} onPress={() => !current && change.mutate(p.plan)} disabled={current || change.isPending} accessibilityRole="button" accessibilityState={{ selected: current }}>
            <Sticker color={current ? colors.yellowSoft : colors.white} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <AppText variant="h2">{p.title}</AppText>
                {current ? <Badge label="Seu plano" color={colors.yellow} /> : <AppText color={colors.purple} style={{ fontWeight: '800' }}>Trocar</AppText>}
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
      {change.error && <AppText color={colors.danger}>{(change.error as Error).message}</AppText>}
    </Screen>
  );
}
