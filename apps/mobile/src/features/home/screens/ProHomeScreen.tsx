import { BOOKING_CAP } from '@lebre/shared';
import { router } from 'expo-router';
import { CreditCard } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Badge, EmptyState, ErrorState, IconButton, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useBookings } from '@/features/bookings/api';
import { AvailableOrderCard } from '@/features/quotes/components/AvailableOrderCard';
import { useAvailableOrders } from '@/features/quotes/api';
import { firstName } from '@/lib/format';
import { colors, spacing } from '@/theme';

export function ProHomeScreen() {
  const { me } = useSession();
  const orders = useAvailableOrders();
  const bookings = useBookings('professional');
  const pro = me?.professional;
  const busy = pro?.status === 'BUSY';
  const active = bookings.data?.filter((b) => b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS').length ?? 0;
  const cap = BOOKING_CAP[pro?.plan ?? 'STANDARD'];

  return (
    <Screen onRefresh={() => orders.refetch()} refreshing={orders.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ gap: 6 }}>
          <AppText variant="small" color={colors.muted}>
            Modo profissional
          </AppText>
          <AppText variant="h1">Oi, {firstName(me?.name) || 'profissional'}!</AppText>
        </View>
        <IconButton icon={CreditCard} label="Assinatura" size={48} onPress={() => router.push('/pro/subscription')} />
      </View>

      <Sticker color={busy ? colors.category.coral : colors.purple} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <Badge label={busy ? 'Ocupado' : 'Disponível'} color={busy ? colors.white : colors.category.mint} dotColor={busy ? colors.danger : colors.success} />
        <AppText variant="h2" color={busy ? colors.ink : colors.white}>
          {active} de {cap} serviços em andamento
        </AppText>
        <AppText variant="small" color={busy ? colors.ink : colors.purpleSoft}>
          {busy
            ? 'Você atingiu o limite do seu plano. Seus orçamentos ficam pausados até liberar uma vaga.'
            : 'Novos pedidos da sua região aparecem aqui. Os mais bem avaliados recebem primeiro.'}
        </AppText>
      </Sticker>

      <SectionHeader title="Pedidos para você" />
      {orders.isLoading ? (
        <Loading />
      ) : orders.error ? (
        <ErrorState error={orders.error} onRetry={() => orders.refetch()} />
      ) : orders.data?.length ? (
        orders.data.map((o) => <AvailableOrderCard key={o.id} order={o} />)
      ) : (
        <EmptyState title="Nenhum pedido agora" message="Avisamos você assim que aparecer um pedido na sua região." />
      )}
    </Screen>
  );
}
