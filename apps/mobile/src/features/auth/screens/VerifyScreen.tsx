import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AppText, Button, Header, Screen } from '@/components';
import { DEMO_CODE } from '@/lib/demo';
import { env } from '@/lib/env';
import { colors } from '@/theme';
import { CODE_LENGTH, CodeInput } from '../components/CodeInput';
import { useSession } from '../session';

/** The code sent to the e-mail. A new e-mail is a new account, which then goes through the sign-up steps. */
export function VerifyScreen() {
  const { email = '', pro } = useLocalSearchParams<{ email: string; pro?: string }>();
  const { verifyCode, sendCode } = useSession();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);

  async function submit(value = code) {
    setLoading(true);
    setError(undefined);
    try {
      await verifyCode(email, value);
      // The index route sends a new account to the sign-up steps, and anyone else in.
      router.replace({ pathname: '/', params: pro ? { pro } : {} });
    } catch (e) {
      setError((e as Error).message);
      setCode('');
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setError(undefined);
    try {
      await sendCode(email);
      setResent(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Screen footer={<Button label="Entrar" onPress={() => submit()} disabled={code.length < CODE_LENGTH} loading={loading} />}>
      <Header />
      <AppText variant="h1">Digite o código</AppText>
      <AppText color={colors.muted}>
        Enviamos para <AppText style={{ fontWeight: '800' }}>{email}</AppText>. Se não chegar em um minuto, olhe também no spam.
        {env.demo ? ` No modo demonstração, use ${DEMO_CODE}.` : ''}
      </AppText>
      <CodeInput source="email" value={code} onChange={setCode} onComplete={submit} />
      {error && <AppText color={colors.danger}>{error}</AppText>}
      <Button label={resent ? 'Código reenviado' : 'Reenviar código'} variant="ghost" onPress={resend} disabled={resent} />
    </Screen>
  );
}
