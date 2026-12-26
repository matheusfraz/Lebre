import type { BookingDetail } from '@lebre/shared';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Button, Sticker, TextField } from '@/components';
import { border, colors, radius, spacing } from '@/theme';
import { useCancelBooking } from '../api';

const OTHER = 'Outro motivo';

/** What usually happens, by who cancels and when. The first one of a late professional is already chosen. */
function reasonsFor(isPro: boolean, underWay: boolean, late: boolean): string[] {
  if (underWay) return ['Combinamos de cancelar', isPro ? 'Não consigo terminar o serviço' : 'O profissional parou o serviço', OTHER];
  if (isPro) return ['Tive um imprevisto', 'Não consigo chegar no horário', OTHER];
  return [...(late ? ['O profissional não chegou'] : []), 'Mudei de ideia', 'Não vou estar em casa', OTHER];
}

interface CancelServiceProps {
  booking: BookingDetail;
  isPro: boolean;
  other: string;
  /** The booked time was more than 30 minutes ago and there was no code: the client's cancellation weighs on the professional. */
  late: boolean;
  onClose: () => void;
}

/** Either side cancels, with a reason, and knows before on whom it weighs. */
export function CancelService({ booking: b, isPro, other, late, onClose }: CancelServiceProps) {
  const cancel = useCancelBooking(b.id);
  const free = late && !isPro;
  const reasons = reasonsFor(isPro, !!b.startedAt, late);
  const [chosen, setChosen] = useState(free ? reasons[0] : '');
  const [note, setNote] = useState('');
  const name = other || (isPro ? 'o cliente' : 'o profissional');
  const text = note.trim();
  const reason = chosen === OTHER ? text : [chosen, text].filter(Boolean).join('. ');

  return (
    <>
      <AppText variant="h2">Cancelar o serviço?</AppText>
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        <AppText variant="h3">Qual é o motivo?</AppText>
        <View accessibilityRole="radiogroup" style={{ gap: spacing.lg }}>
          {reasons.map((r) => (
            <Pressable
              key={r}
              onPress={() => setChosen(r)}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen === r }}
              hitSlop={6}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
            >
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: border.width, borderColor: border.color, padding: 3 }}>
                {chosen === r && <View style={{ flex: 1, borderRadius: 8, backgroundColor: colors.purple }} />}
              </View>
              <AppText variant="label" style={{ flex: 1 }}>
                {r}
              </AppText>
            </Pressable>
          ))}
        </View>
        <TextField
          placeholder={chosen === OTHER ? `Conte para ${name}` : `Conte para ${name} (opcional)`}
          accessibilityLabel={`Conte para ${name}`}
          multiline
          value={note}
          onChangeText={setNote}
          maxLength={240}
          style={{ minHeight: 84 }}
        />
        <View style={{ borderRadius: radius.md, backgroundColor: colors.lavender, padding: spacing.md }}>
          <AppText variant="small">
            {free
              ? `Este cancelamento não conta na sua porcentagem de serviços cumpridos, porque ${name} não chegou.`
              : 'Este cancelamento conta na sua porcentagem de serviços cumpridos.'}
          </AppText>
        </View>
        {cancel.error && <AppText color={colors.danger}>{cancel.error.message}</AppText>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Button flat compact label="Voltar" variant="outline" style={{ flexGrow: 1 }} onPress={onClose} />
          <Button
            flat
            compact
            label="Cancelar serviço"
            variant="destructive"
            style={{ flexGrow: 2 }}
            disabled={reason.length < 3}
            loading={cancel.isPending}
            onPress={() => cancel.mutate(reason, { onSuccess: onClose })}
          />
        </View>
      </Sticker>
    </>
  );
}
