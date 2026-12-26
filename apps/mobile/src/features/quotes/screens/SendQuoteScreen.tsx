import { formatBRL, parseBRL } from '@lebre/shared';
import { useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  AppText,
  Badge,
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Header,
  Loading,
  Screen,
  SectionHeader,
  Sticker,
  TextField,
} from '@/components';
import { useOrder } from '@/features/orders/api';
import { formatDay, formatSchedule } from '@/lib/format';
import { goBack } from '@/lib/navigation';
import { colors, spacing } from '@/theme';
import { useSendQuote } from '../api';
import { ClientHeader } from '../components/AvailableOrderCard';
import { daysUntil, type Start, StartPicker, startOf } from '../components/StartPicker';

type Format = 'fixed' | 'range' | 'visit';
const FORMATS: { key: Format; label: string; hint: string }[] = [
  { key: 'fixed', label: 'Preço fechado', hint: 'Você já sabe quanto vai cobrar pelo serviço todo.' },
  { key: 'range', label: 'Faixa de preço', hint: 'O valor final depende do que encontrar no local.' },
  { key: 'visit', label: 'Visita técnica', hint: 'Você precisa ver antes. Informe o valor da visita.' },
];

export function SendQuoteScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const order = useOrder(orderId);
  const send = useSendQuote(orderId);
  const [format, setFormat] = useState<Format>('fixed');
  const [amount, setAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [message, setMessage] = useState('');
  const [picked, setPicked] = useState<Start>({});
  const [error, setError] = useState<string>();

  const cents = parseBRL(amount);
  const maxCents = parseBRL(maxAmount);
  const start = startOf(picked);
  const valid = !!cents && cents >= 100 && (format !== 'range' || (!!maxCents && maxCents > cents)) && !!start;

  async function submit() {
    if (!cents || !start) return;
    setError(undefined);
    const prefix =
      format === 'range' && maxCents
        ? `Faixa de preço: ${formatBRL(cents)} a ${formatBRL(maxCents)}.`
        : format === 'visit'
          ? 'Valor da visita técnica. O orçamento final sai depois da visita.'
          : '';
    try {
      await send.mutateAsync({
        amountCents: cents,
        message: [prefix, message.trim()].filter(Boolean).join(' ') || undefined,
        proposedStartDate: start.toISOString(),
      });
      goBack();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (order.isLoading)
    return (
      <Screen>
        <Header />
        <Loading />
      </Screen>
    );
  if (order.error || !order.data)
    return (
      <Screen>
        <Header />
        <ErrorState error={order.error} onRetry={() => order.refetch()} />
      </Screen>
    );
  const o = order.data;
  const days = daysUntil(o.startBy);
  if (o.myQuote) {
    return (
      <Screen>
        <Header title="Orçamento" />
        <EmptyState
          title="Você já enviou um orçamento"
          message="Cada profissional manda um orçamento por pedido. Agora é com o cliente: você recebe uma notificação quando ele responder."
          action="Voltar"
          onAction={() => goBack()}
        />
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label="Enviar orçamento" icon={Send} onPress={submit} disabled={!valid} loading={send.isPending} />}>
      <Header title="Orçamento" />
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        {o.client && <ClientHeader client={o.client} rating={o.clientRating} />}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Badge label={o.category.name} color={colors.purpleSoft} />
        </View>
        <AppText>{o.description}</AppText>
        <AppText variant="small" color={colors.muted}>
          {o.address.neighborhood}, {o.address.city}
        </AppText>
      </Sticker>

      <SectionHeader title="Tipo de orçamento" />
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        {FORMATS.map((f) => (
          <Chip key={f.key} label={f.label} selected={format === f.key} onPress={() => setFormat(f.key)} />
        ))}
      </View>
      <AppText variant="small" color={colors.muted}>
        {FORMATS.find((f) => f.key === format)!.hint}
      </AppText>

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <TextField
            label={format === 'range' ? 'De' : format === 'visit' ? 'Valor da visita' : 'Valor'}
            placeholder="R$ 0,00"
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
          />
        </View>
        {format === 'range' && (
          <View style={{ flex: 1 }}>
            <TextField label="Até" placeholder="R$ 0,00" keyboardType="decimal-pad" value={maxAmount} onChangeText={setMaxAmount} />
          </View>
        )}
      </View>

      <SectionHeader title="Que dia você pode ir?" />
      <AppText>
        {o.startBy ? (
          <>
            O cliente quer o serviço <AppText style={{ fontWeight: '800' }}>até {formatDay(o.startBy)}</AppText>. Escolha um dia e uma hora.
          </>
        ) : (
          'O cliente quer o serviço o mais cedo possível. Escolha um dia e uma hora.'
        )}
      </AppText>
      {days.length > 0 ? (
        <StartPicker days={days} value={picked} onChange={setPicked} />
      ) : (
        <AppText color={colors.danger}>O prazo do cliente termina hoje e não sobrou horário.</AppText>
      )}
      {start && (
        <AppText variant="small" color={colors.muted}>
          Se o cliente escolher você, o serviço fica agendado para {formatSchedule(start.toISOString())}.
        </AppText>
      )}

      <TextField
        label="Mensagem para o cliente"
        placeholder="Ex: levo o material, dou 90 dias de garantia."
        multiline
        value={message}
        onChangeText={setMessage}
        maxLength={800}
      />
      {error && <AppText color={colors.danger}>{error}</AppText>}
    </Screen>
  );
}
