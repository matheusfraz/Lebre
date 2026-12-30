import { formatBRL, MAX_STARTS_PER_QUOTE } from '@lebre/shared';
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
  MoneyField,
  Screen,
  SectionHeader,
  Sticker,
  TextField,
} from '@/components';
import { useBookings } from '@/features/bookings/api';
import { useOrder } from '@/features/orders/api';
import { formatDay } from '@/lib/format';
import { goBack } from '@/lib/navigation';
import { colors, spacing } from '@/theme';
import { useSendQuote } from '../api';
import { ClientHeader } from '../components/ClientHeader';
import { daysUntil, StartPicker } from '../components/StartPicker';

type Format = 'fixed' | 'range' | 'visit';
const FORMATS: { key: Format; label: string; hint: string }[] = [
  { key: 'fixed', label: 'Preço fechado', hint: 'Você já sabe quanto vai cobrar pelo serviço todo.' },
  { key: 'range', label: 'Faixa de preço', hint: 'O valor final depende do que encontrar no local.' },
  { key: 'visit', label: 'Visita técnica', hint: 'Você precisa ver antes. Informe o valor da visita.' },
];

/** What the API takes for a quote (`CreateQuoteDto`). */
const MIN_CENTS = 100;
const MAX_CENTS = 10_000_000;

export function SendQuoteScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const order = useOrder(orderId);
  const bookings = useBookings('professional');
  const send = useSendQuote(orderId);
  const [format, setFormat] = useState<Format>('fixed');
  const [cents, setCents] = useState(0);
  const [maxCents, setMaxCents] = useState(0);
  const [message, setMessage] = useState('');
  const [picked, setPicked] = useState<Date[]>([]);
  const [error, setError] = useState<string>();

  // One may pass while the screen is open.
  const starts = picked.filter((start) => start.getTime() > Date.now());
  const valid = cents >= MIN_CENTS && (format !== 'range' || maxCents > cents) && starts.length > 0;

  async function submit() {
    if (!valid) return;
    setError(undefined);
    const prefix =
      format === 'range'
        ? `Faixa de preço: ${formatBRL(cents)} a ${formatBRL(maxCents)}.`
        : format === 'visit'
          ? 'Valor da visita técnica. O orçamento final sai depois da visita.'
          : '';
    try {
      await send.mutateAsync({
        amountCents: cents,
        message: [prefix, message.trim()].filter(Boolean).join(' ') || undefined,
        starts: starts.map((start) => start.toISOString()),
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
  // Same rule as the API: once finished, the professional is free again.
  const booked = (bookings.data ?? []).filter((b) => b.status === 'SCHEDULED' && !b.completedByProAt && !b.notDoneAt);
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
    <Screen
      footer={
        <Button
          label={valid ? `Enviar orçamento de ${formatBRL(cents)}` : 'Enviar orçamento'}
          icon={Send}
          onPress={submit}
          disabled={!valid}
          loading={send.isPending}
        />
      }
    >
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
          <MoneyField
            label={format === 'range' ? 'De' : format === 'visit' ? 'Valor da visita' : 'Valor'}
            cents={cents}
            onChangeCents={setCents}
            maxCents={MAX_CENTS}
          />
        </View>
        {format === 'range' && (
          <View style={{ flex: 1 }}>
            <MoneyField
              label="Até"
              cents={maxCents}
              onChangeCents={setMaxCents}
              maxCents={MAX_CENTS}
              error={maxCents > 0 && maxCents <= cents ? 'Precisa ser maior que o "De".' : undefined}
            />
          </View>
        )}
      </View>

      <SectionHeader title="Quando você pode ir?" />
      <AppText>
        {o.startBy ? (
          <>
            O cliente quer o serviço <AppText style={{ fontWeight: '800' }}>até {formatDay(o.startBy)}</AppText>. Marque até{' '}
            {MAX_STARTS_PER_QUOTE} horários e ele escolhe um.
          </>
        ) : (
          `O cliente quer o serviço o mais cedo possível. Marque até ${MAX_STARTS_PER_QUOTE} horários e ele escolhe um.`
        )}
      </AppText>
      {days.length > 0 ? (
        <StartPicker days={days} value={starts} onChange={setPicked} booked={booked.map((b) => new Date(b.scheduledStart))} />
      ) : (
        <AppText color={colors.danger}>O prazo do cliente termina hoje e não sobrou horário.</AppText>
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
