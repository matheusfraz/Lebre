import type { ReportReason } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, Flag } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Button, Chip, Header, Screen, TextField } from '@/components';
import { firstName } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';
import { useReport } from '../api';
import { useBlockActions } from '../hooks/useBlockActions';

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'HARASSMENT', label: 'Assédio' },
  { value: 'SCAM', label: 'Golpe' },
  { value: 'FAKE_PROFILE', label: 'Perfil falso' },
  { value: 'SPAM', label: 'Spam' },
  { value: 'OTHER', label: 'Outro' },
];

/**
 * "Denunciar", from the "⋯" menu of a profile: a reason, an optional text and "Também bloquear esta
 * pessoa", checked by default. The report goes to the Lebre team; the person is not told who reported.
 */
export function ReportScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const report = useReport();
  const { announceBlocked, leaveProfile } = useBlockActions();
  const [reason, setReason] = useState<ReportReason>();
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const who = firstName(name) || 'esta pessoa';

  function submit() {
    if (!reason) return;
    report.mutate(
      { userId: id, reason, details: details.trim() || undefined, block: alsoBlock },
      {
        onSuccess: (result) => {
          if (result.blocked) {
            leaveProfile();
            announceBlocked(name ?? null, result.bookedServices);
          } else {
            router.back();
            Alert.alert('Denúncia enviada', 'Obrigado por avisar. A equipe do Lebre vai analisar.');
          }
        },
        onError: () => Alert.alert('Denúncia não enviada', 'Tente de novo em instantes.'),
      },
    );
  }

  return (
    <Screen>
      <Header title={`Denunciar ${who}`} />

      <AppText color={colors.muted}>
        A equipe do Lebre analisa cada denúncia. {firstName(name) || 'A pessoa'} não fica sabendo quem denunciou.
      </AppText>

      <AppText variant="h3">O que aconteceu?</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {REASONS.map((r) => (
          <Chip key={r.value} label={r.label} selected={reason === r.value} onPress={() => setReason(r.value)} />
        ))}
      </View>

      <TextField
        label="Conte mais (opcional)"
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={1000}
        placeholder="O que a pessoa fez, quando e onde (no chat, no serviço...)"
      />

      <Pressable
        onPress={() => setAlsoBlock((v) => !v)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: alsoBlock }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
      >
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: radius.sm,
            borderWidth: 2.5,
            borderColor: colors.ink,
            backgroundColor: alsoBlock ? colors.purple : colors.white,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {alsoBlock && <Check size={18} color={colors.white} strokeWidth={3} />}
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="h3">Também bloquear esta pessoa</AppText>
          <AppText variant="small" color={colors.muted}>
            Vocês param de trocar mensagens, pedidos e orçamentos, e a pessoa some do app para você.
          </AppText>
        </View>
      </Pressable>

      <Button label="Enviar denúncia" variant="destructive" icon={Flag} onPress={submit} disabled={!reason} loading={report.isPending} />
    </Screen>
  );
}
