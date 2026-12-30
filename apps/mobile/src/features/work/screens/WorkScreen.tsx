import { BOOKING_CAP, type MeProfessional } from '@lebre/shared';
import { router, useFocusEffect } from 'expo-router';
import { CalendarCheck, Clock, IdCard, Inbox, Send, XCircle } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  Hint,
  Loading,
  SectionHeader,
  Sticker,
  SummaryPill,
  TabCards,
  TabPage,
} from '@/components';
import { useSuspension } from '@/features/account/api';
import { SuspensionCard } from '@/features/account/components/SuspensionCard';
import { useSession } from '@/features/auth/session';
import { useBookings } from '@/features/bookings/api';
import { Schedule } from '@/features/bookings/components/Schedule';
import { isOpen } from '@/features/bookings/schedule';
import { useAvailableOrders, useMyQuotes, useNearbyOrdersCount } from '@/features/quotes/api';
import { DirectOrderCard, OpenOrders } from '@/features/quotes/components/ReceivedOrders';
import { isInPlay, SentQuotes } from '@/features/quotes/components/SentQuotes';
import { RenewSubscriptionCard } from '@/features/subscription/components/RenewSubscriptionCard';
import { countWords } from '@/lib/format';
import { colors, spacing } from '@/theme';

type Section = 'received' | 'quotes' | 'schedule';

/**
 * The "Trabalho" tab of every professional: new orders from the region, quotes sent and the schedule. One without a
 * subscription (cancelled and over, not paid, free period over) keeps it with what they already had: "Novos" invites
 * them back and holds only the direct orders that came before.
 */
export function WorkScreen() {
  const { me, reloadMe } = useSession();
  // Look again each time the tab opens: the approval of the documents, or the last day of the subscription.
  useFocusEffect(useCallback(() => reloadMe(), [reloadMe]));
  const pro = me?.professional;
  if (!pro) return <ProfessionalsOnly />;
  if (!pro.verifiedAt) return <VerificationNeeded />;
  return <Work pro={pro} />;
}

/**
 * A professional not approved yet: the tab says the documents come first, by where they stand. The button opens
 * the same verification screen as Perfil > Conta > Verificar identidade.
 */
function VerificationNeeded() {
  const { me, reloadMe } = useSession();
  const verification = me?.professional?.verification;

  const state =
    verification?.status === 'PENDING'
      ? {
          icon: Clock,
          color: colors.purpleSoft,
          title: 'Documentos em análise',
          message: 'Recebemos seus documentos. Você recebe um aviso assim que a análise terminar, e então os pedidos aparecem aqui.',
        }
      : verification?.status === 'REJECTED'
        ? {
            icon: XCircle,
            color: colors.category.coral,
            title: 'Não conseguimos aprovar seus documentos',
            message: 'Veja o motivo abaixo, corrija e envie de novo.',
            button: 'Enviar de novo',
          }
        : {
            icon: IdCard,
            color: colors.white,
            title: 'Verifique seus documentos',
            message:
              'Para usar a aba Trabalho e receber pedidos, envie seu CPF, uma foto do documento e uma selfie. Seu perfil aparece para os clientes depois da aprovação.',
            button: 'Verificar documentos',
          };
  const Icon = state.icon;

  return (
    <TabPage page="work" title="Trabalho" overlap={44} onRefresh={reloadMe} refreshing={false}>
      <Sticker color={state.color} contentStyle={{ padding: spacing.xl, gap: spacing.sm, alignItems: 'center' }}>
        <Icon size={40} color={colors.ink} strokeWidth={2.25} />
        <AppText variant="h2" center>
          {state.title}
        </AppText>
        <AppText center>{state.message}</AppText>
        {verification?.status === 'REJECTED' && verification.reason && (
          <AppText center style={{ fontWeight: '700' }}>
            “{verification.reason}”
          </AppText>
        )}
      </Sticker>
      {state.button && <Button label={state.button} icon={IdCard} variant="secondary" onPress={() => router.push('/pro/verification')} />}
    </TabPage>
  );
}

/** Reached by a link by a client: the tab itself is hidden for them. */
function ProfessionalsOnly() {
  return (
    <TabPage page="work" title="Trabalho" overlap={44}>
      <Sticker contentStyle={{ paddingHorizontal: spacing.lg }}>
        <EmptyState title="Só para profissionais" message="Cadastre-se como profissional para receber pedidos de clientes da sua região." />
      </Sticker>
      <Button label="Quero trabalhar no Lebre" variant="secondary" onPress={() => router.push('/pro/become')} />
    </TabPage>
  );
}

function Work({ pro }: { pro: MeProfessional }) {
  const paused = !pro.working;
  const suspension = useSuspension();
  const { reloadMe } = useSession();
  const [section, setSection] = useState<Section>('received');
  const orders = useAvailableOrders();
  const quotes = useMyQuotes();
  const bookings = useBookings('professional');
  const nearby = useNearbyOrdersCount(paused);
  // The tabs stay mounted, so coming back to this one would show the list as it was: an order may have come in
  // meanwhile, or a client may have accepted a quote.
  const refetchOrders = orders.refetch;
  const refetchBookings = bookings.refetch;
  useFocusEffect(
    useCallback(() => {
      void refetchOrders();
      void refetchBookings();
    }, [refetchOrders, refetchBookings]),
  );
  // The list read while the subscription was active may still have open orders: they no longer count.
  const received = orders.data?.filter((o) => !paused || o.type === 'DIRECT') ?? [];
  const direct = received.filter((o) => o.type === 'DIRECT');
  const open = received.filter((o) => o.type !== 'DIRECT');

  const busy = pro.status === 'BUSY';
  // Same rule as the API: the slot is free as soon as the professional finishes, even while the client does not answer.
  const active = bookings.data?.filter((b) => b.status === 'SCHEDULED' && !b.completedByProAt && !b.notDoneAt).length ?? 0;
  const cap = BOOKING_CAP[pro.plan];
  const current = section === 'received' ? orders : section === 'quotes' ? quotes : bookings;

  const refresh = () => {
    reloadMe();
    return Promise.all([orders.refetch(), quotes.refetch(), bookings.refetch()]);
  };

  return (
    <TabPage
      page="work"
      title="Trabalho"
      overlap={44}
      below={
        <View style={{ gap: 6 }}>
          <SummaryPill
            label={suspension ? 'Suspenso' : paused ? 'Pausado' : busy ? 'Ocupado' : 'Disponível'}
            color={suspension ? colors.danger : paused ? colors.subtle : busy ? colors.danger : colors.success}
          />
          <SummaryPill label={`${active} de ${cap} serviços`} color={colors.purple} />
        </View>
      }
      onRefresh={refresh}
      refreshing={current.isRefetching}
    >
      <TabCards
        value={section}
        onChange={setSection}
        tabs={[
          { value: 'received', label: 'Novos', icon: Inbox, detail: orders.data && countWords(received.length, 'pedido', 'pedidos') },
          {
            value: 'quotes',
            label: 'Orçamentos',
            icon: Send,
            detail: quotes.data && countWords(quotes.data.filter(isInPlay).length, 'em aberto', 'em aberto'),
          },
          {
            value: 'schedule',
            label: 'Agenda',
            icon: CalendarCheck,
            detail: bookings.data && countWords(bookings.data.filter((b) => isOpen(b, 'professional')).length, 'marcado', 'marcados'),
          },
        ]}
      />

      {suspension && (
        <SuspensionCard
          suspension={suspension}
          text="Até lá você não recebe pedidos nem manda orçamentos. Os serviços da Agenda continuam até o fim."
        />
      )}
      {paused && section === 'received' && <RenewSubscriptionCard professional={pro} nearby={nearby.data} />}
      {busy && !paused && !suspension && section !== 'schedule' && (
        <Hint
          icon={Clock}
          color={colors.ink}
          text="Você chegou ao limite do seu plano. Seus orçamentos ficam pausados até você concluir um serviço."
        />
      )}

      {current.isLoading ? (
        <Loading />
      ) : current.error ? (
        <ErrorState error={current.error} onRetry={() => current.refetch()} />
      ) : section === 'received' ? (
        received.length ? (
          <>
            {direct.length > 0 && paused && <SectionHeader title="Chegaram antes e esperam sua resposta" />}
            {direct.map((o) => (
              <DirectOrderCard key={o.id} order={o} />
            ))}
            {open.length > 0 && (
              <>
                <SectionHeader title="Abertos na sua região" count={countWords(open.length, 'pedido', 'pedidos')} />
                <OpenOrders orders={open} />
              </>
            )}
          </>
        ) : paused || suspension ? null : (
          <EmptyState title="Nenhum pedido agora" message="Avisamos você assim que aparecer um pedido na sua região." />
        )
      ) : section === 'quotes' ? (
        quotes.data?.length ? (
          <SentQuotes quotes={quotes.data} />
        ) : (
          <EmptyState title="Nenhum orçamento enviado" message="Os orçamentos que você mandar aparecem aqui, com a resposta do cliente." />
        )
      ) : (
        <Schedule bookings={bookings.data ?? []} side="professional" />
      )}
    </TabPage>
  );
}
