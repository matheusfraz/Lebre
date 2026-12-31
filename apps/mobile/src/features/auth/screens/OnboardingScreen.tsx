import { normalizePhoneBR } from '@lebre/shared';
import { router } from 'expo-router';
import { ArrowRight, Phone, UserRound } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { type TextInput, View } from 'react-native';
import { AppText, Button, Screen, TextField } from '@/components';
import { useUpdateMe } from '@/features/profile/api';
import { ApiError } from '@/lib/api';
import { isMobilePhoneBR, maskPhoneBR } from '@/lib/format';
import { queryClient } from '@/lib/query';
import { signUpType } from '@/lib/sign-up-type';
import { colors, spacing } from '@/theme';
import { SignUpSteps } from '../components/SignUpSteps';
import { meQueryOptions, useSession } from '../session';

/**
 * Sign-up step 2, right after the e-mail code of a new account: name and phone. The phone is not
 * confirmed by SMS here; only a professional confirms theirs, when verifying their documents.
 * No CPF either: a client does not need one; it is asked only to become a professional.
 * The terms and the privacy policy were accepted on the step before (`legal/UpdatedTermsScreen`).
 */
export function OnboardingScreen() {
  const { me, signOut } = useSession();
  const update = useUpdateMe();
  const phoneRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [name, setName] = useState(me?.name ?? '');
  const [phone, setPhone] = useState(maskPhoneBR(me?.phone ?? ''));
  const [error, setError] = useState<string>();

  const cleanName = name.trim().replace(/\s+/g, ' ');
  const nameOk = cleanName.length >= 2;
  const phoneOk = isMobilePhoneBR(phone);

  async function submit() {
    setError(undefined);
    try {
      await update.mutateAsync({ name: cleanName, phone: normalizePhoneBR(phone) });
      const fresh = await queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 });
      // An account that already has an address (it signed up before) is done here.
      if (fresh.onboarded) router.replace('/');
      else router.push({ pathname: '/addresses/new', params: { signup: '1' } });
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400 ? 'Confira o celular, com DDD.' : (e as Error).message);
    }
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.md }}>
          <Button label="Continuar" icon={ArrowRight} onPress={submit} disabled={!nameOk || !phoneOk} loading={update.isPending} />
          <Button label="Entrar com outra conta" variant="ghost" onPress={signOut} />
        </View>
      }
    >
      <SignUpSteps current={2} />
      <AppText variant="h1">Como podemos te chamar?</AppText>
      <AppText color={colors.muted}>
        {signUpType.get() === 'professional'
          ? 'Use seu nome verdadeiro: ele aparece no seu perfil e é conferido com o seu documento. O celular serve para combinar o serviço com quem aceitar o seu orçamento.'
          : 'Seu nome aparece para o profissional quando você faz um pedido. O celular, só depois que você aceita um orçamento, para vocês combinarem o serviço.'}
      </AppText>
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
        onSubmitEditing={() => phoneRef.current?.focus()}
      />
      <TextField
        ref={phoneRef}
        label="Celular"
        icon={Phone}
        placeholder="(32) 99876-5432"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        value={phone}
        onChangeText={(t) => setPhone(maskPhoneBR(t))}
        error={error ?? (phone.replace(/\D/g, '').length >= 10 && !phoneOk ? 'Use um celular com DDD.' : undefined)}
        onSubmitEditing={nameOk && phoneOk ? submit : undefined}
      />
    </Screen>
  );
}
