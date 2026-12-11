import { router } from 'expo-router';
import { ArrowRight, FileText } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Screen, Sticker } from '@/components';
import { meQueryOptions, useSession } from '@/features/auth/session';
import { queryClient } from '@/lib/query';
import { colors, spacing } from '@/theme';
import { useAcceptLegal } from '../api';
import { TermsCheckbox } from '../components/TermsCheckbox';

/**
 * Shown before anything else when the terms or the privacy policy have a version this account has not
 * accepted (`me.pendingConsents`): after a change, and for accounts made before the acceptance existed.
 */
export function UpdatedTermsScreen() {
  const { me, signOut } = useSession();
  const accept = useAcceptLegal();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string>();
  const pending = me?.pendingConsents ?? [];
  const what =
    pending.length === 1 ? (pending[0] === 'terms' ? 'os Termos de Uso' : 'a Política de Privacidade') : 'os Termos de Uso e a Política de Privacidade';

  async function submit() {
    setError(undefined);
    try {
      await accept.mutateAsync(pending);
      await queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 });
      router.replace('/');
    } catch {
      setError('Não conseguimos salvar o aceite. Confira a internet e tente de novo.');
    }
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.md }}>
          <Button label="Continuar" icon={ArrowRight} onPress={submit} disabled={!checked || pending.length === 0} loading={accept.isPending} />
          <Button label="Sair da conta" variant="ghost" onPress={signOut} disabled={accept.isPending} />
        </View>
      }
    >
      <Sticker color={colors.category.lilac} contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        <FileText size={28} color={colors.ink} strokeWidth={2.5} />
        <AppText variant="h3" style={{ flex: 1 }}>
          Atualizamos {what}.
        </AppText>
      </Sticker>
      <AppText variant="h1">Antes de continuar</AppText>
      <AppText color={colors.muted}>Para seguir usando o Lebre, leia e aceite a versão nova. Toque nos nomes para abrir o texto.</AppText>
      <TermsCheckbox checked={checked} onChange={setChecked} />
      {error && <AppText color={colors.danger}>{error}</AppText>}
    </Screen>
  );
}
