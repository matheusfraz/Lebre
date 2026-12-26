import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, AtSign } from 'lucide-react-native';
import { useState } from 'react';
import { AppText, Button, Header, Screen, TextField } from '@/components';
import { DEMO_CODE } from '@/lib/demo';
import { env } from '@/lib/env';
import { isEmail } from '@/lib/format';
import { colors } from '@/theme';
import { SocialButtons } from '../components/SocialButtons';
import { useSession } from '../session';
import { SignInCancelled } from '../social';

/**
 * Sign-in and sign-up: Apple (iPhone) or Google in one tap, or the e-mail and then a 6-digit code sent to it.
 * Whichever way, a new account goes through the same sign-up steps (terms, name and phone, address).
 */
export function SignInScreen() {
  const { pro } = useLocalSearchParams<{ pro?: string }>();
  const { sendCode, signInWithGoogle, signInWithApple } = useSession();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [socialError, setSocialError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<'google' | 'apple'>();
  const clean = email.trim().toLowerCase();
  const valid = isEmail(clean);

  async function submit() {
    setLoading(true);
    setError(undefined);
    try {
      const request = await sendCode(clean);
      router.push({ pathname: '/verify', params: { email: clean, pro, late: request === 'late' ? '1' : undefined } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function social(provider: 'google' | 'apple') {
    setBusy(provider);
    setSocialError(undefined);
    try {
      await (provider === 'google' ? signInWithGoogle() : signInWithApple());
      // The index route sends a new account to the sign-up steps, and anyone else in.
      router.replace({ pathname: '/', params: pro ? { pro } : {} });
    } catch (e) {
      if (!(e instanceof SignInCancelled)) setSocialError((e as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <Screen footer={<Button label="Receber código" icon={ArrowRight} onPress={submit} disabled={!valid || !!busy} loading={loading} />}>
      <Header />
      <AppText variant="h1">Entre no Lebre</AppText>
      <AppText color={colors.muted}>
        Use sua conta Google ou Apple, ou receba um código de 6 dígitos no e-mail. Sem senha para lembrar.
      </AppText>
      <SocialButtons onSignIn={social} busy={busy} disabled={loading} />
      {socialError && <AppText color={colors.danger}>{socialError}</AppText>}
      <TextField
        icon={AtSign}
        placeholder="voce@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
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
