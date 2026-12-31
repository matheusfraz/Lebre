import { MAX_REPORT_PHOTOS, type MyReport } from '@lebre/shared';
import { Send } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText, Button, PhotoField, Sticker, TextField } from '@/components';
import { ApiError } from '@/lib/api';
import { colors, spacing } from '@/theme';
import { useAddToReport } from '../api';
import { REPORT_REASONS } from '../reasons';
import { ReportStatusBadge } from './ReportStatusBadge';

const day = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
const images = (n: number) => (n === 1 ? '1 imagem' : `${n} imagens`);

/** A report of mine: what I sent and, while it is open, a form to add more to it. */
export function ReportDetails({ report: r }: { report: MyReport }) {
  return (
    <>
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <ReportStatusBadge status={r.status} />
        <View style={{ gap: 4 }}>
          <AppText variant="h3">{REPORT_REASONS[r.reason]}</AppText>
          <AppText variant="small" color={colors.muted}>
            Enviada em {day(r.createdAt)}
            {r.photoCount > 0 && ` · ${images(r.photoCount)} no total`}
          </AppText>
          {r.details && <AppText>{r.details}</AppText>}
        </View>
        {r.additions.map((a) => (
          <View key={a.id} style={{ gap: 4, borderTopWidth: 1, borderColor: colors.gridLine, paddingTop: spacing.md }}>
            <AppText variant="small" color={colors.muted}>
              Você completou em {day(a.createdAt)}
              {a.photoCount > 0 && ` · mais ${images(a.photoCount)}`}
            </AppText>
            {a.details && <AppText>{a.details}</AppText>}
          </View>
        ))}
      </Sticker>
      {r.status === 'OPEN' ? (
        <AddToReport report={r} />
      ) : (
        <AppText color={colors.muted}>
          Já analisamos esta denúncia. Se acontecer algo novo, você pode denunciar de novo pelo perfil da pessoa.
        </AppText>
      )}
    </>
  );
}

function AddToReport({ report }: { report: MyReport }) {
  const add = useAddToReport();
  const [details, setDetails] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  // The limit is for the whole report, with the images already sent.
  const left = Math.max(0, MAX_REPORT_PHOTOS - report.photoCount);
  const text = details.trim();

  function submit() {
    add.mutate(
      { reportId: report.id, details: text || undefined, photoUris: photos },
      {
        onSuccess: () => {
          setDetails('');
          setPhotos([]);
          Alert.alert('Denúncia completada', 'Juntamos o que você mandou à sua denúncia.');
        },
        onError: (error) =>
          Alert.alert(
            'Não foi possível completar',
            error instanceof ApiError && error.code === 'report_closed'
              ? 'Já analisamos esta denúncia. Se acontecer algo novo, denuncie de novo pelo perfil da pessoa.'
              : 'Tente de novo em instantes.',
          ),
      },
    );
  }

  return (
    <>
      <TextField
        label="Quer contar mais alguma coisa?"
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={1000}
        placeholder="O que faltou dizer ou o que aconteceu depois"
      />
      <View style={{ gap: spacing.sm }}>
        <AppText variant="h3">Mais imagens (opcional)</AppText>
        <AppText variant="small" color={colors.muted}>
          {left === 0
            ? `Você já enviou as ${MAX_REPORT_PHOTOS} imagens que cabem numa denúncia.`
            : `${left === 1 ? 'Cabe mais 1' : `Cabem mais ${left}`}. Só a equipe do Lebre vê.`}
        </AppText>
        {left > 0 && <PhotoField photos={photos} onChange={setPhotos} max={left} />}
      </View>
      <Button label="Completar denúncia" icon={Send} onPress={submit} disabled={!text && photos.length === 0} loading={add.isPending} />
    </>
  );
}
