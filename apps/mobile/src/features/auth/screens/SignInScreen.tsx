import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, AtSign } from 'lucide-react-native';
import { useState } from 'react';
import { AppText, Button, Header, Screen, TextField } from '@/components';
import { DEMO_CODE } from '@/lib/demo';
import { env } from '@/lib/env';
import { isEmail } from '@/lib/format';
import { colors } from '@/theme';
import { useSession } from '../session';

/** Sign-in and sign-up: the e-mail, then a 6-digit code sent to it. */
export function SignInScreen() {
  const { pro } = useLocalSearchParams<{ pro?: string }>();
  const { sendCode } = useSession();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const clean = email.trim().toLowerCase();
  const valid = isEmail(clean);

  async function submit() {
    setLoading(true);
    setError(undefined);
    try {
      await sendCode(clean);
      router.push({ pathname: '/verify', params: { email: clean, pro } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen footer={<Button label="Receber código" icon={ArrowRight} onPress={submit} disabled={!valid} loading={loading} />}>
      <Header />
      <AppText variant="h1">Qual é o seu e-mail?</AppText>
      <AppText color={colors.muted}>Vamos mandar um código de 6 dígitos para você entrar. Sem senha para lembrar.</AppText>
      <TextField
        icon={AtSign}
        placeholder="voce@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        autoFocus
        maxLength={254}
        value={email}
        onChangeText={setEmail}
        error={error ?? (email.length > 5 && !valid ? 'Confira o e-mail.' : undefined)}
        hint={env.demo ? `Modo demonstração: qualquer e-mail funciona e o código é ${DEMO_CODE}.` : undefined}
        onSubmitEditing={valid ? submit : undefined}
      />
    </Screen>
  );
}
