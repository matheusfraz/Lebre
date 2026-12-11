import { normalizePhoneBR } from '@lebre/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, Phone, UserRound } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { AppText, Button, Screen, TextField } from '@/components';
import { useAcceptLegal } from '@/features/legal/api';
import { TermsCheckbox } from '@/features/legal/components/TermsCheckbox';
import { useUpdateMe } from '@/features/profile/api';
import { ApiError } from '@/lib/api';
import { isMobilePhoneBR, maskPhoneBR } from '@/lib/format';
import { queryClient } from '@/lib/query';
import { colors, spacing } from '@/theme';
import { SignUpSteps } from '../components/SignUpSteps';
import { meQueryOptions, useSession } from '../session';

/**
 * Sign-up step 2, right after the e-mail code of a new account: name and phone. The phone is not
 * confirmed by SMS here; only a professional confirms theirs, when verifying their documents.
 * No CPF either: a client does not need one; it is asked only to become a professional.
 * This is where the person starts giving personal data, so it also asks to accept the terms and the
 * privacy policy (LGPD): Continuar stays off until the box is checked, and the acceptance is saved first.
 */
export function OnboardingScreen() {
  const { pro } = useLocalSearchParams<{ pro?: string }>();
  const { me, signOut } = useSession();
  const update = useUpdateMe();
  const accept = useAcceptLegal();
  const phoneRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [name, setName] = useState(me?.name ?? '');
  const [phone, setPhone] = useState(maskPhoneBR(me?.phone ?? ''));
  const [error, setError] = useState<string>();
  const [termsChecked, setTermsChecked] = useState(false);
  const [termsError, setTermsError] = useState<string>();
  // Empty when this account already accepted the current versions (it left the sign-up halfway before).
  const pendingConsents = me?.pendingConsents ?? [];
  const termsOk = pendingConsents.length === 0 || termsChecked;

  const cleanName = name.trim().replace(/\s+/g, ' ');
  const nameOk = cleanName.length >= 2;
  const phoneOk = isMobilePhoneBR(phone);

  async function submit() {
    setError(undefined);
    setTermsError(undefined);
    if (pendingConsents.length) {
      try {
        await accept.mutateAsync(pendingConsents);
      } catch {
        return setTermsError('Não conseguimos salvar o aceite. Confira a internet e tente de novo.');
      }
    }
    try {
      await update.mutateAsync({ name: cleanName, phone: normalizePhoneBR(phone) });
      const fresh = await queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 });
      // An account that already has an address (it signed up before) is done here.
      if (fresh.onboarded) router.replace('/');
      else router.push({ pathname: '/addresses/new', params: { signup: '1', ...(pro ? { pro } : {}) } });
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400 ? 'Confira o celular, com DDD.' : (e as Error).message);
    }
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.md }}>
          <Button label="Continuar" icon={ArrowRight} onPress={submit} disabled={!nameOk || !phoneOk || !termsOk} loading={update.isPending || accept.isPending} />
          <Button label="Usar outro e-mail" variant="ghost" onPress={signOut} />
        </View>
      }
    >
      <SignUpSteps current={2} />
      <AppText variant="h1">Como podemos te chamar?</AppText>
      <AppText color={colors.muted}>Seu nome aparece para o profissional quando você faz um pedido. O celular, só depois que você aceita um orçamento, para vocês combinarem o serviço.</AppText>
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
        onSubmitEditing={nameOk && phoneOk && termsOk ? submit : undefined}
      />
      {pendingConsents.length > 0 && <TermsCheckbox checked={termsChecked} onChange={setTermsChecked} />}
      {termsError && <AppText color={colors.danger}>{termsError}</AppText>}
    </Screen>
  );
}
