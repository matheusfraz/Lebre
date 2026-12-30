import { MAX_ORDER_PHOTOS, MAX_QUOTES_PER_ORDER } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Chip, Header, Loading, PhotoField, Screen, SectionHeader, Sticker, TextField } from '@/components';
import { useSuspension } from '@/features/account/api';
import { SuspendedOrder } from '@/features/account/components/SuspendedOrder';
import { useStartConversation } from '@/features/conversations/api';
import { useProfessional } from '@/features/professionals/api';
import { useSelectedAddress } from '@/features/profile/hooks/useSelectedAddress';
import { directDeadline } from '@/lib/format';
import { goBack } from '@/lib/navigation';
import { colors, spacing } from '@/theme';
import { useCategories, useCreateOrder } from '../api';
import { CategoryTile, TileGrid } from '../components/CategoryTile';
import { DeadlineOptions } from '../components/DeadlineOptions';

export function NewOrderScreen() {
  const params = useLocalSearchParams<{ categoryId?: string; professionalId?: string; name?: string; from?: string }>();
  // Made from the chat: always direct to that professional, and the order shows up in the conversation.
  const fromChat = (params.from === 'chat' || params.from === 'other-chat') && !!params.professionalId;
  const categories = useCategories();
  const target = useProfessional(params.professionalId);
  const { address: current, addresses } = useSelectedAddress();
  const create = useCreateOrder();
  const startChat = useStartConversation();
  const suspension = useSuspension();

  const [pickedCategory, setCategoryId] = useState(params.categoryId);
  const [description, setDescription] = useState('');
  const [startWithinDays, setStartWithinDays] = useState<number>();
  const [addressId, setAddressId] = useState<string>();
  const [photos, setPhotos] = useState<string[]>([]);
  const [direct, setDirect] = useState(!!params.professionalId);
  const [error, setError] = useState<string>();

  // A direct order can only use the categories the professional works in.
  const proCategories = target.data?.categories.map((c) => c.category);
  const options = direct ? proCategories : categories.data;
  const categoryId = options?.some((c) => c.id === pickedCategory) ? pickedCategory : options?.length === 1 ? options[0].id : undefined;
  // Starts on the address chosen on the home screen.
  const selectedAddress = addressId ?? current?.id;
  const canSubmit = !!categoryId && description.trim().length >= 10 && !!selectedAddress;

  async function submit() {
    setError(undefined);
    try {
      const order = await create.mutateAsync({
        type: direct ? 'DIRECT' : 'OPEN',
        targetProfessionalId: direct ? params.professionalId : undefined,
        categoryId: categoryId!,
        addressId: selectedAddress!,
        description: description.trim(),
        startWithinDays,
        photoUris: photos,
      });
      if (params.from === 'other-chat') await openTheirChat();
      else if (fromChat) goBack();
      else router.replace(`/orders/${order.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** Two professionals: the order is in the chat where I am the client, not in the one it was made from. */
  async function openTheirChat() {
    try {
      const chat = await startChat.mutateAsync(params.professionalId!);
      router.replace({ pathname: '/chats/[id]', params: { id: chat.id, name: params.name ?? '' } });
    } catch {
      // The order was sent anyway.
      goBack();
    }
  }

  if (suspension) return <SuspendedOrder suspension={suspension} />;

  return (
    <Screen
      footer={
        <Button
          label={direct ? `Enviar para ${params.name?.split(' ')[0] ?? 'o profissional'}` : 'Pedir orçamentos'}
          icon={Send}
          onPress={submit}
          disabled={!canSubmit}
          loading={create.isPending || startChat.isPending}
        />
      }
    >
      <Header title="Novo pedido" />

      {fromChat && (
        <Sticker color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">Pedido para {params.name?.split(' ')[0] ?? 'o profissional'}</AppText>
          <AppText variant="small" color={colors.muted}>
            Ele aparece na sua conversa e em Pedidos. {params.name?.split(' ')[0] ?? 'O profissional'} tem {directDeadline} para mandar o
            orçamento.
          </AppText>
        </Sticker>
      )}

      {params.professionalId && !fromChat && (
        <Sticker color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <AppText variant="h3">Para quem vai o pedido?</AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Chip
              label={`Só para ${params.name?.split(' ')[0] ?? 'este profissional'}`}
              selected={direct}
              onPress={() => setDirect(true)}
            />
            <Chip label={`Até ${MAX_QUOTES_PER_ORDER} profissionais`} selected={!direct} onPress={() => setDirect(false)} />
          </View>
          <AppText variant="small" color={colors.muted}>
            {direct
              ? `O profissional tem ${directDeadline} para responder. Se não responder a tempo, você pode reabrir o pedido para todos os profissionais.`
              : 'Os profissionais mais bem avaliados da região recebem primeiro.'}
          </AppText>
        </Sticker>
      )}

      <SectionHeader title="Qual serviço?" />
      {direct && (
        <AppText variant="small" color={colors.muted}>
          Só aparecem as especialidades de {params.name?.split(' ')[0] ?? 'este profissional'}.
        </AppText>
      )}
      {categories.isLoading || (direct && target.isLoading) ? (
        <Loading />
      ) : (
        <TileGrid>
          {options?.map((c) => (
            <CategoryTile key={c.id} category={c} selected={c.id === categoryId} onPress={() => setCategoryId(c.id)} />
          ))}
        </TileGrid>
      )}

      <TextField
        label="Descreva o que precisa"
        placeholder="Ex: trocar 4 tomadas da sala e instalar um ventilador de teto."
        multiline
        value={description}
        onChangeText={setDescription}
        maxLength={1000}
        hint="Quanto mais detalhes, melhores os orçamentos."
      />

      <SectionHeader title="Para quando?" />
      <DeadlineOptions value={startWithinDays} onChange={setStartWithinDays} />
      <AppText variant="small" color={colors.muted}>
        {startWithinDays
          ? 'Cada orçamento já vem com dias e horas dentro desse prazo. Você escolhe o que for melhor.'
          : 'Cada orçamento já vem com dias e horas. Você escolhe o que for melhor.'}
      </AppText>

      <SectionHeader title="Fotos (opcional)" />
      <PhotoField photos={photos} onChange={setPhotos} max={MAX_ORDER_PHOTOS} />

      <SectionHeader title="Onde?" action="Novo endereço" onAction={() => router.push('/addresses/new')} />
      {addresses.data?.length ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          {addresses.data.map((a) => (
            <Chip key={a.id} label={a.text} selected={a.id === selectedAddress} onPress={() => setAddressId(a.id)} />
          ))}
        </View>
      ) : (
        <Button label="Adicionar endereço" icon={Plus} variant="outline" compact onPress={() => router.push('/addresses/new')} />
      )}
      <AppText variant="small" color={colors.muted}>
        Os profissionais só veem o bairro. O endereço completo aparece depois que você aceitar um orçamento.
      </AppText>
      {error && <AppText color={colors.danger}>{error}</AppText>}
    </Screen>
  );
}
