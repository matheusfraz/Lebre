import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { AppText, Button, Header, Screen, TextField } from '@/components';
import { env } from '@/lib/env';
import { colors } from '@/theme';
import { useSession } from '../session';

/** (11) 98765-4321 */
function maskPhone(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function SignInScreen() {
  const { pro } = useLocalSearchParams<{ pro?: string }>();
  const { sendCode } = useSession();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const valid = phone.replace(/\D/g, '').length >= 10;

  async function submit() {
    setLoading(true);
    setError(undefined);
    try {
      await sendCode(phone);
      router.push({ pathname: '/verify', params: { phone, pro } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen footer={<Button label="Receber código" icon={ArrowRight} onPress={submit} disabled={!valid} loading={loading} />}>
      <Header />
      <AppText variant="h1">Qual é o seu celular?</AppText>
      <AppText color={colors.muted}>Vamos mandar um código por SMS. Seu número só aparece para o profissional depois que você aceitar um orçamento.</AppText>
      <TextField
        icon={Phone}
        placeholder="(11) 98765-4321"
        keyboardType="phone-pad"
        autoFocus
        value={phone}
        onChangeText={(t) => setPhone(maskPhone(t))}
        error={error}
        hint={env.demo ? 'Modo demonstração: qualquer número funciona.' : undefined}
        onSubmitEditing={valid ? submit : undefined}
      />
    </Screen>
  );
}
