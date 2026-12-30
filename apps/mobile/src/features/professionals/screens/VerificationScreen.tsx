import { FREE_UNTIL_LABEL, MIN_PROFESSIONAL_AGE, type MeProfessional } from '@lebre/shared';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, Camera, Clock, CreditCard, IdCard, Lock, Send, UserRound, XCircle, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Button, Header, Screen, SectionHeader, Sticker, TextField } from '@/components';
import { useSession } from '@/features/auth/session';
import { paymentsOffered } from '@/features/subscription/availability';
import { formatCpf, isValidCpf } from '@/features/subscription/card';
import { colors, radius, spacing } from '@/theme';
import { proIntent } from '@/lib/pro-intent';
import { type PickedPhoto, useCheckCpf, useSubmitVerification, verificationErrorMessage } from '../api';

type PhotoSlot = 'documentFront' | 'documentBack' | 'selfie';

const SLOTS: { key: PhotoSlot; label: string; hint: string; icon: LucideIcon }[] = [
  { key: 'documentFront', label: 'Documento: frente', hint: 'RG ou CNH, o lado com a foto', icon: IdCard },
  { key: 'documentBack', label: 'Documento: verso', hint: 'O outro lado do mesmo documento', icon: IdCard },
  { key: 'selfie', label: 'Selfie com o documento', hint: 'Seu rosto e o documento aparecendo', icon: UserRound },
];

/**
 * Identity verification of a professional, right after the choice of plan (`?from=signup`) and from the
 * profile. Sends CPF, birth date, both sides of a photo ID (RG or CNH, the digital CNH works too) and a
 * selfie holding it; the admin compares them on the admin site. Until approved the profile is not shown to
 * clients. Approved: who has no card yet can register it (not charged before the free period ends).
 */
export function VerificationScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const afterSignup = from === 'signup';
  const { me, reloadMe } = useSession();
  const pro = me?.professional;
  // Already a professional who came back through "Quero trabalhar no Lebre": that intent is done here.
  useEffect(() => proIntent.clear(), []);

  // Under review: look again now and then, so the approval shows without leaving the screen.
  const pending = pro?.verification?.status === 'PENDING' && !pro.verifiedAt;
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => void reloadMe(), 30_000);
    return () => clearInterval(timer);
  }, [pending, reloadMe]);

  if (!pro) {
    return (
      <Screen>
        <Header title="Verificar identidade" />
        <AppText>Crie seu perfil de profissional primeiro.</AppText>
        <Button label="Quero trabalhar no Lebre" onPress={() => router.replace('/pro/become')} />
      </Screen>
    );
  }
  if (pro.verifiedAt) return <Approved pro={pro} />;
  if (pending) return <UnderReview afterSignup={afterSignup} />;
  return <Form afterSignup={afterSignup} rejectedReason={pro.verification?.status === 'REJECTED' ? pro.verification.reason : null} />;
}

/** DD/MM/AAAA as typed, the slashes added on the way. */
function formatBirthDate(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}

/** DD/MM/AAAA to YYYY-MM-DD, or null when the day does not exist. */
function parseBirthDate(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function ageOf(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  const now = new Date();
  const hadBirthday = now.getMonth() + 1 > month || (now.getMonth() + 1 === month && now.getDate() >= day);
  return now.getFullYear() - year - (hadBirthday ? 0 : 1);
}

function Form({ afterSignup, rejectedReason }: { afterSignup: boolean; rejectedReason: string | null }) {
  const checkCpf = useCheckCpf();
  const submit = useSubmitVerification();
  const [cpf, setCpf] = useState('');
  const [cpfError, setCpfError] = useState<string>();
  const [birth, setBirth] = useState('');
  const [photos, setPhotos] = useState<Partial<Record<PhotoSlot, PickedPhoto>>>({});
  const [error, setError] = useState<string>();
  const sending = useRef(false);

  const birthDate = parseBirthDate(birth);
  const birthError =
    birth.length === 10 && !birthDate
      ? 'Data inválida.'
      : birthDate && ageOf(birthDate) < MIN_PROFESSIONAL_AGE
        ? `É preciso ter ${MIN_PROFESSIONAL_AGE} anos ou mais.`
        : birthDate && ageOf(birthDate) > 120
          ? 'Confira o ano.'
          : undefined;
  const cpfDigitsError = cpf.length === 14 && !isValidCpf(cpf) ? 'Confira o CPF: os números não batem.' : undefined;
  const complete =
    isValidCpf(cpf) && !cpfError && !!birthDate && !birthError && !!photos.documentFront && !!photos.documentBack && !!photos.selfie;

  // Asks the API once the CPF is complete and its digits add up: catches a CPF already used by another professional.
  function onCpfChange(text: string) {
    const formatted = formatCpf(text);
    setCpf(formatted);
    setCpfError(undefined);
    if (formatted.length === 14 && isValidCpf(formatted)) {
      checkCpf.mutate(formatted.replace(/\D/g, ''), { onError: (e) => setCpfError(verificationErrorMessage(e)) });
    }
  }

  async function pick(slot: PhotoSlot, source: 'camera' | 'library') {
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.7,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      cameraType: slot === 'selfie' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
    };
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Sem acesso à câmera', 'Libere a câmera para o Lebre nos ajustes do celular, ou escolha uma foto da galeria.');
        return;
      }
    }
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) {
      const { uri, width, height } = result.assets[0];
      setPhotos((p) => ({ ...p, [slot]: { uri, width, height } }));
    }
  }

  function choose(slot: PhotoSlot) {
    Alert.alert(SLOTS.find((s) => s.key === slot)!.label, undefined, [
      { text: 'Tirar foto', onPress: () => void pick(slot, 'camera') },
      { text: 'Escolher da galeria', onPress: () => void pick(slot, 'library') },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  async function send() {
    if (!complete || !birthDate || sending.current) return;
    sending.current = true;
    setError(undefined);
    try {
      await submit.mutateAsync({
        cpf: cpf.replace(/\D/g, ''),
        birthDate,
        documentFront: photos.documentFront!,
        documentBack: photos.documentBack!,
        selfie: photos.selfie!,
      });
      // `me` now says PENDING, so this screen shows "Em análise".
    } catch (e) {
      setError(verificationErrorMessage(e));
    } finally {
      sending.current = false;
    }
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.md }}>
          {error && (
            <AppText color={colors.danger} accessibilityLiveRegion="polite">
              {error}
            </AppText>
          )}
          <Button label="Enviar para análise" icon={Send} onPress={send} loading={submit.isPending} disabled={!complete} />
          {afterSignup && <Button label="Fazer depois" variant="ghost" onPress={() => router.replace('/profile')} />}
        </View>
      }
    >
      <Header title="Verificar identidade" back={!afterSignup} />
      {rejectedReason ? (
        <Sticker color={colors.category.coral} contentStyle={{ padding: spacing.lg, gap: 4 }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
            <XCircle size={22} color={colors.ink} strokeWidth={2.5} />
            <AppText variant="h3">Não conseguimos aprovar</AppText>
          </View>
          <AppText>{rejectedReason}</AppText>
          <AppText variant="small">Corrija e envie de novo abaixo.</AppText>
        </Sticker>
      ) : (
        <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, gap: 4 }}>
          <AppText variant="h3">Falta pouco para receber pedidos</AppText>
          <AppText variant="small">
            Para a segurança de todos, a equipe do Lebre confere a identidade de cada profissional. Seu perfil aparece para os clientes
            assim que for aprovado.
          </AppText>
        </Sticker>
      )}

      <TextField
        label="CPF"
        placeholder="000.000.000-00"
        keyboardType="number-pad"
        value={cpf}
        onChangeText={onCpfChange}
        maxLength={14}
        error={cpfDigitsError ?? cpfError}
        hint={checkCpf.isPending ? 'Conferindo…' : undefined}
      />
      <TextField
        label="Data de nascimento"
        placeholder="DD/MM/AAAA"
        keyboardType="number-pad"
        value={birth}
        onChangeText={(t) => setBirth(formatBirthDate(t))}
        maxLength={10}
        error={birthError}
      />

      <SectionHeader title="Fotos" />
      <AppText variant="small" color={colors.muted}>
        RG ou CNH. A CNH digital também serve: envie um print de cada lado. Tire as fotos num lugar claro, sem reflexo, com o documento
        inteiro aparecendo.
      </AppText>
      {SLOTS.map((slot) => (
        <PhotoTile key={slot.key} slot={slot} uri={photos[slot.key]?.uri} onPress={() => choose(slot.key)} />
      ))}

      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
        <Lock size={16} color={colors.success} strokeWidth={2.75} style={{ marginTop: 2 }} />
        <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
          Só a equipe do Lebre vê seus documentos, e eles são apagados 30 dias depois da análise. O CPF fica guardado com criptografia e
          nunca aparece no seu perfil.
        </AppText>
      </View>
    </Screen>
  );
}

function PhotoTile({ slot, uri, onPress }: { slot: (typeof SLOTS)[number]; uri?: string; onPress: () => void }) {
  const Icon = slot.icon;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${slot.label}: ${uri ? 'trocar foto' : 'adicionar foto'}`}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.lg,
          borderWidth: 2.5,
          borderStyle: uri ? 'solid' : 'dashed',
          borderColor: colors.ink,
          backgroundColor: uri ? colors.successSoft : colors.white,
        }}
      >
        {uri ? (
          <Image source={{ uri }} style={{ width: 64, height: 64, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink }} />
        ) : (
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.sm,
              borderWidth: 2,
              borderColor: colors.ink,
              backgroundColor: colors.lavender,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon size={28} color={colors.ink} strokeWidth={2.25} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <AppText variant="h3">{slot.label}</AppText>
          <AppText variant="small" color={colors.muted}>
            {uri ? 'Toque para trocar' : slot.hint}
          </AppText>
        </View>
        {uri ? (
          <BadgeCheck size={24} color={colors.success} strokeWidth={2.5} />
        ) : (
          <Camera size={24} color={colors.ink} strokeWidth={2.5} />
        )}
      </View>
    </Pressable>
  );
}

function UnderReview({ afterSignup }: { afterSignup: boolean }) {
  const { reloadMe } = useSession();
  return (
    <Screen onRefresh={() => reloadMe()} refreshing={false}>
      <Header title="Verificar identidade" back={!afterSignup} />
      <Sticker color={colors.purpleSoft} contentStyle={{ padding: spacing.xl, gap: spacing.sm, alignItems: 'center' }}>
        <Clock size={40} color={colors.ink} strokeWidth={2.25} />
        <AppText variant="h2" center>
          Documentos em análise
        </AppText>
        <AppText center>
          Recebemos seu CPF, o documento e a selfie. Você recebe um aviso assim que a análise terminar. Enquanto isso, seu perfil ainda não
          aparece para os clientes.
        </AppText>
      </Sticker>
      <Button label="Voltar ao início" variant="secondary" onPress={() => router.replace('/home')} />
    </Screen>
  );
}

/** Approved: what comes next is the way to pay (during the free period it can wait until its last day). */
function Approved({ pro }: { pro: MeProfessional }) {
  const needsCardNow = !pro.subscriptionActive;
  const freeWithoutCard = !!pro.cardRequiredBy && pro.subscriptionActive;
  return (
    <Screen>
      <Header title="Verificar identidade" />
      <Sticker color={colors.successSoft} contentStyle={{ padding: spacing.xl, gap: spacing.sm, alignItems: 'center' }}>
        <BadgeCheck size={40} color={colors.success} strokeWidth={2.5} />
        <AppText variant="h2" center>
          Identidade verificada
        </AppText>
        <AppText center>
          {pro.working
            ? 'Seu perfil já aparece para os clientes da sua cidade e você já pode receber pedidos.'
            : 'Escolha como pagar a assinatura para aparecer para os clientes e receber pedidos.'}
        </AppText>
      </Sticker>
      {freeWithoutCard && (
        <AppText variant="small" color={colors.muted} center>
          Você usa o Lebre de graça até {FREE_UNTIL_LABEL}. Para continuar depois disso, escolha como pagar até lá: nada é cobrado antes.
        </AppText>
      )}
      {(needsCardNow || freeWithoutCard) && paymentsOffered && (
        <Button
          label="Escolher como pagar"
          icon={CreditCard}
          variant={needsCardNow ? 'primary' : 'secondary'}
          onPress={() => router.push('/pro/payment')}
        />
      )}
      {pro.working && <Button label="Ver pedidos" onPress={() => router.replace('/work')} />}
    </Screen>
  );
}
