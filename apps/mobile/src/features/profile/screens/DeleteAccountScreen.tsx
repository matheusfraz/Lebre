import { router } from 'expo-router';
import { Check, Trash2, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText, Button, Header, Screen, Sticker, TextField } from '@/components';
import { useSession } from '@/features/auth/session';
import { revokeGoogle } from '@/features/auth/social';
import { ApiError } from '@/lib/api';
import { colors, spacing } from '@/theme';
import { useDeleteAccount, useSubscription } from '../api';

/** The word typed to confirm, so the account is never deleted by a stray tap. */
const CONFIRM_WORD = 'EXCLUIR';

function Line({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
      <Check size={18} color={colors.ink} strokeWidth={2.75} style={{ marginTop: 2 }} />
      <AppText style={{ flex: 1 }}>{children}</AppText>
    </View>
  );
}

/**
 * Perfil > Conta > Excluir conta. Says plainly what is erased and what stays (without the name) for the
 * people the user worked with, then asks for the word EXCLUIR. The API refuses while a service is booked.
 */
export function DeleteAccountScreen() {
  const { me, signOut } = useSession();
  const deleteAccount = useDeleteAccount();
  const [word, setWord] = useState('');
  const [error, setError] = useState<string>();
  const confirmed = word.trim().toUpperCase() === CONFIRM_WORD;
  const pro = !!me?.professional;
  // Only the person can cancel what Apple renews. What Google Play renews, the API cancels.
  const bought = useSubscription(pro).data?.store.current;
  const byApple = bought?.store === 'APPLE' && bought.renews;

  async function submit() {
    setError(undefined);
    try {
      await deleteAccount.mutateAsync();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'account_suspended') return setError(e.message);
      if (e instanceof ApiError && e.status === 409) {
        return setError('Você tem um serviço agendado ou em andamento. Conclua ou cancele o serviço antes de excluir a conta.');
      }
      return setError('Não foi possível excluir a conta agora. Nada foi apagado. Tente de novo em instantes.');
    }
    // The API already revoked a Sign in with Apple; Google's is revoked here, where the Google session is.
    await revokeGoogle();
    await signOut();
    router.replace('/welcome');
    Alert.alert('Conta excluída', 'Seus dados foram apagados. Obrigado por ter usado o Lebre.');
  }

  return (
    <Screen>
      <Header title="Excluir conta" />

      <Sticker
        color={colors.category.coral}
        contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
      >
        <TriangleAlert size={28} color={colors.ink} strokeWidth={2.5} />
        <AppText variant="h3" style={{ flex: 1 }}>
          Isso não pode ser desfeito. A conta e os seus dados são apagados para sempre.
        </AppText>
      </Sticker>

      {byApple && (
        <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">Cancele antes sua assinatura na App Store</AppText>
          <AppText>
            Só você pode cancelar: no iPhone, abra Ajustes, toque no seu nome e em Assinaturas. Se não cancelar, a Apple continua cobrando
            mesmo com a conta excluída.
          </AppText>
        </Sticker>
      )}

      <AppText variant="h3">O que é apagado</AppText>
      <View style={{ gap: spacing.sm }}>
        <Line>Nome, e-mail, celular e foto de perfil</Line>
        <Line>Endereços e fotos dos seus pedidos</Line>
        {pro && <Line>CPF, fotos do documento e selfie, e o seu perfil de profissional</Line>}
        {pro && !byApple && <Line>A assinatura de profissional é cancelada: nada mais é cobrado</Line>}
        <Line>Favoritos, alertas e notificações</Line>
        <Line>{`Pedidos em aberto são cancelados${pro ? ' e seus orçamentos são retirados' : ''}`}</Line>
      </View>

      <AppText variant="h3">O que continua, sem o seu nome</AppText>
      <AppText color={colors.muted}>
        Conversas, avaliações e serviços já feitos continuam para quem trabalhou com você, como "Usuário do Lebre", sem nome, foto ou
        contato. Recibos de pagamento e o aceite dos termos ficam guardados porque a lei exige.
      </AppText>
      <AppText color={colors.muted}>
        Se você entrou com Google ou Apple, o Lebre também sai da lista de apps conectados da sua conta. Você pode criar uma conta nova
        depois com o mesmo e-mail, Google ou Apple, mas ela começa do zero.
      </AppText>

      <TextField
        label={`Para confirmar, digite ${CONFIRM_WORD}`}
        value={word}
        onChangeText={setWord}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder={CONFIRM_WORD}
        error={error}
      />

      <Button
        label="Excluir minha conta"
        variant="destructive"
        icon={Trash2}
        onPress={submit}
        disabled={!confirmed}
        loading={deleteAccount.isPending}
      />
      <Button label="Voltar sem excluir" variant="ghost" onPress={() => router.back()} disabled={deleteAccount.isPending} />
    </Screen>
  );
}
