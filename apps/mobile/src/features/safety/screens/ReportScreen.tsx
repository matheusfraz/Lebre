import { MAX_REPORT_PHOTOS, type ReportReason } from '@lebre/shared';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, Flag } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Button, Chip, Header, Loading, PhotoField, Screen, TextField } from '@/components';
import { useProfessional } from '@/features/professionals/api';
import { ApiError } from '@/lib/api';
import { firstName } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';
import { useMyReports, useReport } from '../api';
import { ReportDetails } from '../components/ReportDetails';
import { useBlockActions } from '../hooks/useBlockActions';
import { REPORT_REASONS } from '../reasons';

/**
 * "Denunciar", from the "⋯" menu of a profile: a reason, an optional text, up to 3 optional images and "Também bloquear esta
 * pessoa", checked by default. The report goes to the Lebre team; the person is not told who reported.
 * Opened from a work photo, the photo is the reason and blocking starts unchecked.
 * While a report of mine against them is open there is no second one: the screen shows it, to add more.
 */
export function ReportScreen() {
  const { id, name, workPhotoId } = useLocalSearchParams<{ id: string; name?: string; workPhotoId?: string }>();
  const report = useReport();
  // Opened from a work photo of the profile, already loaded there.
  const workPhoto = useProfessional(workPhotoId ? id : undefined).data?.workPhotos.find((w) => w.id === workPhotoId);
  const { announceBlocked, leaveProfile } = useBlockActions();
  const [reason, setReason] = useState<ReportReason | undefined>(workPhotoId ? 'WORK_PHOTO' : undefined);
  const [details, setDetails] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [alsoBlock, setAlsoBlock] = useState(!workPhotoId);
  const who = firstName(name) || 'esta pessoa';
  const mine = useMyReports();
  // Not while sending: the new report would replace the form as the screen closes.
  const open = report.isPending || report.isSuccess ? undefined : mine.data?.find((r) => r.target.id === id && r.status === 'OPEN');

  function submit() {
    if (!reason) return;
    report.mutate(
      { userId: id, reason, details: details.trim() || undefined, photoUris: photos, workPhotoId, block: alsoBlock },
      {
        onSuccess: (result) => {
          if (result.blocked) {
            leaveProfile();
            announceBlocked(name ?? null, result.bookedServices);
          } else {
            router.back();
            Alert.alert('Denúncia enviada', 'Obrigado por avisar. A equipe do Lebre vai analisar.');
          }
        },
        onError: (error) =>
          Alert.alert(
            'Denúncia não enviada',
            error instanceof ApiError && error.code === 'report_open'
              ? error.message
              : photos.length
                ? 'Tente de novo em instantes ou envie sem as imagens.'
                : 'Tente de novo em instantes.',
          ),
      },
    );
  }

  if (mine.isLoading || open) {
    return (
      <Screen>
        <Header title={`Denunciar ${who}`} />
        {open ? (
          <>
            <AppText variant="h3">Você já denunciou {who}, e estamos analisando.</AppText>
            <ReportDetails report={open} />
          </>
        ) : (
          <Loading />
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title={`Denunciar ${who}`} />

      <AppText color={colors.muted}>
        A equipe do Lebre analisa cada denúncia. {firstName(name) || 'A pessoa'} não fica sabendo quem denunciou.
      </AppText>

      {workPhoto && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Image
            source={{ uri: workPhoto.thumbUrl }}
            contentFit="cover"
            style={{ width: 72, height: 72, borderRadius: radius.md, borderWidth: 2, borderColor: colors.control }}
          />
          <AppText style={{ flex: 1 }}>Esta foto vai junto na denúncia, por ser falsa ou imprópria.</AppText>
        </View>
      )}

      {!workPhotoId && (
        <>
          <AppText variant="h3">O que aconteceu?</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {(Object.keys(REPORT_REASONS) as ReportReason[])
              .filter((r) => r !== 'WORK_PHOTO')
              .map((r) => (
                <Chip key={r} label={REPORT_REASONS[r]} selected={reason === r} onPress={() => setReason(r)} />
              ))}
          </View>
        </>
      )}

      <TextField
        label="Conte mais (opcional)"
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={1000}
        placeholder={
          workPhotoId
            ? 'O trabalho não é dessa pessoa, a foto mostra alguém...'
            : 'O que a pessoa fez, quando e onde (no chat, no serviço...)'
        }
      />

      <View style={{ gap: spacing.sm }}>
        <AppText variant="h3">Imagens (opcional)</AppText>
        <AppText variant="small" color={colors.muted}>
          Até {MAX_REPORT_PHOTOS}, como prints da conversa ou fotos. Só a equipe do Lebre vê.
        </AppText>
        <PhotoField photos={photos} onChange={setPhotos} max={MAX_REPORT_PHOTOS} />
      </View>

      <Pressable
        onPress={() => setAlsoBlock((v) => !v)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: alsoBlock }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
      >
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: radius.sm,
            borderWidth: 2,
            borderColor: colors.control,
            backgroundColor: alsoBlock ? colors.purple : colors.white,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {alsoBlock && <Check size={18} color={colors.white} strokeWidth={3} />}
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="h3">Também bloquear esta pessoa</AppText>
          <AppText variant="small" color={colors.muted}>
            Vocês param de trocar mensagens, pedidos e orçamentos, e a pessoa some do app para você.
          </AppText>
        </View>
      </Pressable>

      <Button label="Enviar denúncia" variant="destructive" icon={Flag} onPress={submit} disabled={!reason} loading={report.isPending} />
    </Screen>
  );
}
