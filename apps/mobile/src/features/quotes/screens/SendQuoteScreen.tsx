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
import { formatWhen, isUrgent } from '@/lib/format';
import { goBack } from '@/lib/navigation';
import { colors, spacing } from '@/theme';
import { useSendQuote } from '../api';
import { ClientHeader } from '../components/AvailableOrderCard';
import { UrgentBadge } from '../components/UrgentBadge';
import { urgentStartOptions } from '../start-options';

type Format = 'fixed' | 'range' | 'visit';
const FORMATS: { key: Format; label: string; hint: string }[] = [
  { key: 'fixed', label: 'Preço fechado', hint: 'Você já sabe quanto vai cobrar pelo serviço todo.' },
  { key: 'range', label: 'Faixa de preço', hint: 'O valor final depende do que encontrar no local.' },
  { key: 'visit', label: 'Visita técnica', hint: 'Você precisa ver antes. Informe o valor da visita.' },
];
const DAYS = [
  { label: 'Hoje', offset: 0 },
  { label: 'Amanhã', offset: 1 },
  { label: 'Em 2 dias', offset: 2 },
  { label: 'Próxima semana', offset: 7 },
];
const TIMES = [
  { label: 'Manhã (8h)', hour: 8 },
  { label: 'Tarde (14h)', hour: 14 },
  { label: 'Noite (18h)', hour: 18 },
];

function startDate(offset: number, hour: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(hour, 0, 0, 0);
  return d;
}

export function SendQuoteScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const order = useOrder(orderId);
  const send = useSendQuote(orderId);
  const [format, setFormat] = useState<Format>('fixed');
  const [amount, setAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [message, setMessage] = useState('');
  const [day, setDay] = useState(1);
  const [hour, setHour] = useState(8);
  const [urgentStart, setUrgentStart] = useState<string>();
  const [error, setError] = useState<string>();

  const cents = parseBRL(amount);
  const maxCents = parseBRL(maxAmount);
  // An urgent order only takes a start inside its 24 h; the others take any date.
  const urgentUntil = isUrgent(order.data?.urgentUntil) ? order.data.urgentUntil : null;
  const urgentOptions = urgentUntil ? urgentStartOptions(urgentUntil) : [];
  const urgentOption = urgentOptions.find((o) => o.label === urgentStart) ?? urgentOptions[0];
  const start = urgentOption?.date ?? startDate(day, hour);
  const startInPast = start.getTime() <= Date.now();
  const valid = !!cents && cents >= 100 && (format !== 'range' || (!!maxCents && maxCents > cents)) && !startInPast;

  async function submit() {
    if (!cents) return;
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
        {urgentUntil && <UrgentBadge until={urgentUntil} />}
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

      <SectionHeader title="Quando pode começar?" />
      {urgentUntil ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          {urgentOptions.map((u) => (
            <Chip key={u.label} label={u.label} selected={u === urgentOption} onPress={() => setUrgentStart(u.label)} />
          ))}
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            {DAYS.map((d) => (
              <Chip key={d.label} label={d.label} selected={day === d.offset} onPress={() => setDay(d.offset)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            {TIMES.map((t) => (
              <Chip key={t.label} label={t.label} selected={hour === t.hour} onPress={() => setHour(t.hour)} />
            ))}
          </View>
        </>
      )}
      <AppText variant="small" color={startInPast ? colors.danger : colors.muted}>
        {startInPast ? 'Esse horário já passou. Escolha outro.' : `Início: ${formatWhen(start.toISOString())}`}
      </AppText>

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
