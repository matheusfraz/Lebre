import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, AtSign, UserRound } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { AppText, Button, Screen, TextField } from '@/components';
import { useUpdateMe } from '@/features/profile/api';
import { ApiError } from '@/lib/api';
import { queryClient } from '@/lib/query';
import { colors, spacing } from '@/theme';
import { SignUpSteps } from '../components/SignUpSteps';
import { meQueryOptions, useSession } from '../session';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Sign-up step 2, right after the SMS code of a new account: name and e-mail.
 * No CPF here: a client does not need one; it is asked only to become a professional.
 */
export function OnboardingScreen() {
  const { pro } = useLocalSearchParams<{ pro?: string }>();
  const { me, signOut } = useSession();
  const update = useUpdateMe();
  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [name, setName] = useState(me?.name ?? '');
  const [email, setEmail] = useState(me?.email ?? '');
  const [error, setError] = useState<string>();

  const cleanName = name.trim().replace(/\s+/g, ' ');
  const cleanEmail = email.trim().toLowerCase();
  const nameOk = cleanName.length >= 2;
  const emailOk = EMAIL.test(cleanEmail);

  async function submit() {
    setError(undefined);
    try {
      await update.mutateAsync({ name: cleanName, email: cleanEmail });
      const fresh = await queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 });
      // An account that already has an address (it signed up before) is done here.
      if (fresh.onboarded) router.replace('/');
      else router.push({ pathname: '/addresses/new', params: { signup: '1', ...(pro ? { pro } : {}) } });
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? 'Esse e-mail já está em outra conta. Use outro e-mail.' : (e as Error).message);
    }
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.md }}>
          <Button label="Continuar" icon={ArrowRight} onPress={submit} disabled={!nameOk || !emailOk} loading={update.isPending} />
          <Button label="Usar outro número" variant="ghost" onPress={signOut} />
        </View>
      }
    >
      <SignUpSteps current={2} />
      <AppText variant="h1">Como podemos te chamar?</AppText>
      <AppText color={colors.muted}>Seu nome aparece para o profissional quando você faz um pedido. O e-mail é para recibos e para recuperar a conta.</AppText>
      <TextField
        label="Nome"
        icon={UserRound}
        placeholder="Seu nome e sobrenome"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        autoFocus
        maxLength={80}
        value={name}
        onChangeText={setName}
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <TextField
        ref={emailRef}
        label="E-mail"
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
        error={error ?? (email.length > 5 && !emailOk ? 'Confira o e-mail.' : undefined)}
        onSubmitEditing={nameOk && emailOk ? submit : undefined}
      />
    </Screen>
  );
}
