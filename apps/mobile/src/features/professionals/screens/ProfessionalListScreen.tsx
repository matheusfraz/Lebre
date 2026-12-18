import { router, useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { AppText, Button, EmptyState, ErrorState, Header, Loading, Screen } from '@/components';
import { useSelectedAddress } from '@/features/profile/hooks/useSelectedAddress';
import { colors } from '@/theme';
import { useProfessionals } from '../api';
import { ProfessionalCard } from '../components/ProfessionalCard';

export function ProfessionalListScreen() {
  const { categoryId, name } = useLocalSearchParams<{ categoryId: string; name?: string }>();
  const { address, addresses } = useSelectedAddress();
  // Professionals serve a whole city: the city of the address picked on the home screen.
  const list = useProfessionals({ categoryId, city: address?.city });

  return (
    <Screen
      footer={
        <Button label="Pedir orçamentos" icon={Plus} onPress={() => router.push({ pathname: '/orders/new', params: { categoryId } })} />
      }
      onRefresh={() => list.refetch()}
      refreshing={list.isRefetching}
    >
      <Header title={name ?? 'Profissionais'} />
      <AppText color={colors.muted}>
        {address ? `Em ${address.city}. ` : ''}Escolha alguém para um pedido direto, ou peça orçamentos para até 5 profissionais de uma vez.
      </AppText>
      {!address && !addresses.isLoading ? (
        <EmptyState
          title="Onde é o serviço?"
          message="Cadastre um endereço para ver quem atende na sua cidade."
          action="Adicionar endereço"
          onAction={() => router.push('/addresses/new')}
        />
      ) : list.isLoading ? (
        <Loading />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.data?.length ? (
        list.data.map((p) => <ProfessionalCard key={p.id} pro={p} category={name} />)
      ) : (
        <EmptyState
          title="Ninguém por aqui ainda"
          message="Faça um pedido mesmo assim: avisamos você quando um profissional chegar na sua cidade."
        />
      )}
    </Screen>
  );
}
