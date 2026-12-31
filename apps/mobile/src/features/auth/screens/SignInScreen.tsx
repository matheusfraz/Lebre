import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowRight, AtSign, UserPlus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { AppText, Button, Header, Screen, TextField } from '@/components';
import { DEMO_CODE } from '@/lib/demo';
import { env } from '@/lib/env';
import { isEmail } from '@/lib/format';
import { signUpType } from '@/lib/sign-up-type';
import { colors } from '@/theme';
import { SignUpSteps } from '../components/SignUpSteps';
import { SocialButtons } from '../components/SocialButtons';
import { AccountNotFound } from '../email-code';
import { useSession } from '../session';
import { SignInCancelled } from '../social';

/**
 * Sign-in and sign-up: Apple (iPhone) or Google in one tap, or the e-mail and then a 6-digit code sent to it.
 * From "Cadastrar", with client or professional already chosen, a new e-mail gets an account and then goes through the
 * sign-up steps. From "Entrar no Lebre", an e-mail without an account is told so here, with no code sent. Google and
 * Apple create the account on their own, so there the index route asks client or professional after it.
 */
export function SignInScreen() {
  const { sendCode, signInWithGoogle, signInWithApple } = useSession();
  // Filled in when it comes from "Entrar" with an e-mail that had no account.
  const { email: typed = '' } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typed);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string>();
  const [socialError, setSocialError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<'google' | 'apple'>();
  // The choice this screen was opened with. Back here from "Cadastrar", "Entrar no Lebre" is again only for who has an account.
  const [type] = useState(signUpType.get);
  useFocusEffect(
    useCallback(() => {
      if (!type) signUpType.clear();
    }, [type]),
  );
  const clean = email.trim().toLowerCase();
  const valid = isEmail(clean);

  async function submit() {
    setLoading(true);
    setError(undefined);
    setNotFound(false);
    try {
      const request = await sendCode(clean);
      router.push({ pathname: '/verify', params: { email: clean, late: request === 'late' ? '1' : undefined } });
    } catch (e) {
      setNotFound(e instanceof AccountNotFound);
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
      router.replace('/');
    } catch (e) {
      if (!(e instanceof SignInCancelled)) setSocialError((e as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <Screen footer={<Button label="Receber código" icon={ArrowRight} onPress={submit} disabled={!valid || !!busy} loading={loading} />}>
      <Header />
      {type && <SignUpSteps current={1} />}
      <AppText variant="h1">{type ? 'Crie sua conta' : 'Entre no Lebre'}</AppText>
      <AppText color={colors.muted}>
        Use sua conta Google ou Apple, ou receba um código de 6 dígitos no e-mail. Sem senha para lembrar.
        {type ? ' Se você já tem cadastro, entra na mesma conta.' : ''}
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
        onChangeText={(text) => {
          setEmail(text);
          // What was said was about the e-mail before.
          setError(undefined);
          setNotFound(false);
        }}
        error={error ?? (email.length > 5 && !valid ? 'Confira o e-mail.' : undefined)}
        hint={env.demo ? `Modo demonstração: ${type ? 'qualquer e-mail funciona e ' : ''}o código é ${DEMO_CODE}.` : undefined}
        onSubmitEditing={valid ? submit : undefined}
      />
      {notFound && (
        <Button
          label="Cadastrar com esse e-mail"
          icon={UserPlus}
          variant="outline"
          onPress={() => router.push({ pathname: '/sign-up', params: { email: clean } })}
        />
      )}
    </Screen>
  );
}
