import type { MeProfessional, NearbyOrdersCount } from '@lebre/shared';
import { router } from 'expo-router';
import { CreditCard } from 'lucide-react-native';
import { AppText, Button, Sticker } from '@/components';
import { colors, spacing } from '@/theme';

/** What the person reads, by how they got here. */
function copyFor(status: MeProfessional['subscriptionStatus']): { title: string; message: string; button: string } {
  switch (status) {
    case 'TRIAL':
      return {
        title: 'Assine para receber pedidos',
        message: 'Seu período grátis acabou. Assine para voltar a aparecer para os clientes e receber pedidos novos.',
        button: 'Assinar',
      };
    case 'AWAITING_PAYMENT':
      return {
        title: 'Falta pagar o Pix',
        message: 'Você volta a receber pedidos novos assim que o Pix da assinatura for confirmado.',
        button: 'Ver assinatura',
      };
    default:
      return {
        title: 'Sua assinatura acabou',
        message: 'Assine de novo para receber pedidos. Seu perfil, suas avaliações e sua verificação estão guardados.',
        button: 'Assinar de novo',
      };
  }
}

/** In place of new orders for a professional without a subscription: what they are missing, and the way back. */
export function RenewSubscriptionCard({ professional, nearby }: { professional: MeProfessional; nearby?: NearbyOrdersCount }) {
  const copy = copyFor(professional.subscriptionStatus);
  return (
    <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <AppText variant="h2">{copy.title}</AppText>
      {!!nearby?.count && (
        <Sticker contentStyle={{ padding: spacing.md }}>
          <AppText style={{ fontWeight: '800' }}>
            {nearby.count === 1 ? '1 pedido novo' : `${nearby.count} pedidos novos`} na sua cidade nos últimos {nearby.days} dias
          </AppText>
        </Sticker>
      )}
      <AppText>{copy.message}</AppText>
      {professional.activeJobs > 0 && <AppText>Os serviços que você já pegou continuam na Agenda, até o fim.</AppText>}
      <Button label={copy.button} icon={CreditCard} variant="secondary" onPress={() => router.push('/pro/subscription')} />
    </Sticker>
  );
}
