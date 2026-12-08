import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AppText, Button, Header, Screen } from '@/components';
import { env } from '@/lib/env';
import { colors, radius, spacing } from '@/theme';
import { useSession } from '../session';

const LENGTH = 6;

export function VerifyScreen() {
  const { phone = '', pro } = useLocalSearchParams<{ phone: string; pro?: string }>();
  const { verifyCode, sendCode } = useSession();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  async function submit(value = code) {
    setLoading(true);
    setError(undefined);
    try {
      await verifyCode(phone, value);
      // The index route sends a new account to the sign-up steps, and anyone else in.
      router.replace({ pathname: '/', params: pro ? { pro } : {} });
    } catch (e) {
      setError((e as Error).message);
      setCode('');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen footer={<Button label="Entrar" onPress={() => submit()} disabled={code.length < LENGTH} loading={loading} />}>
      <Header />
      <AppText variant="h1">Digite o código</AppText>
      <AppText color={colors.muted}>
        Enviamos para <AppText style={{ fontWeight: '800' }}>{phone}</AppText>.
        {env.demo ? ' No modo demonstração, use 123456.' : ''}
      </AppText>

      <Pressable onPress={() => input.current?.focus()} style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between' }}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              aspectRatio: 0.8,
              borderWidth: 2.5,
              borderColor: colors.ink,
              borderRadius: radius.md,
              backgroundColor: i === code.length ? colors.yellowSoft : colors.white,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText variant="h1">{code[i] ?? ''}</AppText>
          </View>
        ))}
      </Pressable>
      <TextInput
        ref={input}
        value={code}
        onChangeText={(t) => {
          const digits = t.replace(/\D/g, '').slice(0, LENGTH);
          setCode(digits);
          if (digits.length === LENGTH) submit(digits);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus
        style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
      />
      {error && <AppText color={colors.danger}>{error}</AppText>}
      <Button label="Reenviar código" variant="ghost" onPress={() => sendCode(phone)} />
    </Screen>
  );
}
