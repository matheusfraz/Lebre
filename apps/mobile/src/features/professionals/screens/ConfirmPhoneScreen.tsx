import { normalizePhoneBR } from '@lebre/shared';
import { router } from 'expo-router';
import { BadgeCheck, MessageSquareText, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, CodeInput, Header, Loading, Screen, Sticker, TextField } from '@/components';
import { CODE_LENGTH } from '@/features/auth/email-code';
import { useSession } from '@/features/auth/session';
import { sendPhoneCode, useConfirmPhone, useUpdateMe } from '@/features/profile/api';
import { DEMO_CODE } from '@/lib/demo';
import { env } from '@/lib/env';
import { isMobilePhoneBR, maskPhoneBR } from '@/lib/format';
import { colors, spacing } from '@/theme';

/**
 * Only professionals confirm their phone by SMS, as part of verifying their identity (with the document
 * and the selfie): it is the number clients call after a booking. Clients never get an SMS.
 * Only reachable from the profile while PHONE_SMS_VERIFICATION (packages/shared) is on.
 */
export function ConfirmPhoneScreen() {
  const { me } = useSession();
  if (!me) {
    return (
      <Screen>
        <Header title="Confirmar celular" />
        <Loading />
      </Screen>
    );
  }
  if (me.phoneVerifiedAt) {
    return (
      <Screen footer={<Button label="Voltar" onPress={() => router.back()} />}>
        <Header title="Celular" />
        <Sticker
          color={colors.category.mint}
          contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
        >
          <BadgeCheck size={28} color={colors.white} fill={colors.purple} strokeWidth={2} />
          <View style={{ flex: 1 }}>
            <AppText variant="h3">{maskPhoneBR(me.phone ?? '')}</AppText>
            <AppText variant="small">Celular confirmado. Se trocar de número em "Editar perfil", confirme o novo aqui.</AppText>
          </View>
        </Sticker>
      </Screen>
    );
  }
  // Mounted once `me` is there, so the field starts with the number typed at sign-up.
  return <ConfirmForm savedPhone={me.phone} />;
}

function ConfirmForm({ savedPhone }: { savedPhone: string | null }) {
  const updateMe = useUpdateMe();
  const confirm = useConfirmPhone();
  const [phone, setPhone] = useState(maskPhoneBR(savedPhone ?? ''));
  const [sentTo, setSentTo] = useState<string>();
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  async function send() {
    const number = normalizePhoneBR(phone);
    setSending(true);
    setError(undefined);
    try {
      // The profile keeps the typed number; the SMS confirms it.
      if (number !== savedPhone) await updateMe.mutateAsync({ phone: number });
      await sendPhoneCode(number);
      setSentTo(number);
      setCode('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function submit(value = code) {
    if (!sentTo) return;
    setError(undefined);
    try {
      await confirm.mutateAsync({ phone: sentTo, code: value });
      router.back();
    } catch (e) {
      setError((e as Error).message);
      setCode('');
    }
  }

  if (!sentTo) {
    return (
      <Screen
        footer={
          <Button
            label="Enviar código por SMS"
            icon={MessageSquareText}
            onPress={send}
            loading={sending}
            disabled={!isMobilePhoneBR(phone)}
          />
        }
      >
        <Header title="Confirmar celular" />
        <AppText variant="h1">Confirme o seu celular</AppText>
        <AppText color={colors.muted}>
          É o número que o cliente usa para falar com você depois de fechar o serviço. Por isso, antes de verificar os seus documentos,
          mandamos um código por SMS.
        </AppText>
        <TextField
          label="Celular"
          icon={Phone}
          placeholder="(32) 99876-5432"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          value={phone}
          onChangeText={(t) => setPhone(maskPhoneBR(t))}
          error={error}
          hint={env.demo ? 'Modo demonstração: nenhum SMS é enviado.' : undefined}
        />
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label="Confirmar" onPress={() => submit()} disabled={code.length < CODE_LENGTH} loading={confirm.isPending} />}>
      <Header title="Confirmar celular" />
      <AppText variant="h1">Digite o código</AppText>
      <AppText color={colors.muted}>
        Mandamos um SMS para <AppText style={{ fontWeight: '800' }}>{maskPhoneBR(sentTo)}</AppText>.
        {env.demo ? ` No modo demonstração, use ${DEMO_CODE}.` : ''}
      </AppText>
      <CodeInput length={CODE_LENGTH} source="sms" value={code} onChange={setCode} onComplete={submit} />
      {error && <AppText color={colors.danger}>{error}</AppText>}
      <Button label="Trocar o número" variant="ghost" onPress={() => setSentTo(undefined)} />
    </Screen>
  );
}
