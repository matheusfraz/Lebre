import { formatBRL, type BookingSummary } from '@lebre/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import { router } from 'expo-router';
import { RefreshControl, ScrollView } from 'react-native';
import {
  CategoryCircle,
  EmptyState,
  ErrorState,
  ListCard,
  ListRow,
  Loading,
  PAGE_MARGIN,
  SectionHeader,
  usePulledRefresh,
} from '@/components';
import { NextService } from '@/features/bookings/components/NextService';
import { accents } from '@/features/bookings/components/Schedule';
import { isOpen, nextService, type Side } from '@/features/bookings/schedule';
import { bookingStatusFor } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** The services between the two people of a chat: the next one, the others still booked, and the ones that are over. */
export function ChatServices({ services, side }: { services: UseQueryResult<BookingSummary[]>; side: Side }) {
  const { refreshing, onRefresh } = usePulledRefresh(services.refetch);
  const all = services.data ?? [];
  const next = nextService(all, side);
  const booked = all.filter((b) => b !== next && isOpen(b, side)).sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
  // The API brings the latest first.
  const past = all.filter((b) => b !== next && !isOpen(b, side));
  return (
    <ScrollView
      contentContainerStyle={{ flexGrow: 1, padding: PAGE_MARGIN, paddingBottom: spacing.xxl, gap: spacing.lg }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.ink} />}
    >
      {services.isLoading ? (
        <Loading />
      ) : services.error ? (
        <ErrorState error={services.error} onRetry={() => void services.refetch()} />
      ) : !all.length ? (
        <EmptyState
          title="Nenhum serviço ainda"
          message={
            side === 'client'
              ? 'Quando você aceitar um orçamento deste profissional, o serviço aparece aqui.'
              : 'Quando este cliente aceitar um orçamento seu, o serviço aparece aqui.'
          }
        />
      ) : (
        <>
          {next && <NextService booking={next} side={side} accent={accents.client} inChat />}
          <Services title="Também marcados" services={booked} side={side} />
          <Services title="Anteriores" services={past} side={side} />
        </>
      )}
    </ScrollView>
  );
}

function Services({ title, services, side }: { title: string; services: BookingSummary[]; side: Side }) {
  if (!services.length) return null;
  return (
    <>
      <SectionHeader title={title} />
      <ListCard>
        {services.map((b) => (
          <ListRow
            key={b.id}
            left={<CategoryCircle slug={b.order.category.slug} />}
            title={b.order.category.name}
            value={formatBRL(b.quote.amountCents)}
            detail={b.order.description}
            status={bookingStatusFor(b, side === 'client')}
            onPress={() => router.push(`/bookings/${b.id}`)}
          />
        ))}
      </ListCard>
    </>
  );
}
