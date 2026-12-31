import { WORK_PHOTO_CAPTION_MAX } from '@lebre/shared';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, ConfirmModal, Header, Screen, Sticker, TextField } from '@/components';
import { colors, spacing } from '@/theme';
import { useAddWorkPhoto, useDeleteWorkPhoto, useMyProfessional, useSetWorkPhotoCaption } from '../api';

type Params = { id: string; uri?: string; width?: string; height?: string };

/** One work photo of mine: the picked one before it is published (`id` = "new"), or a published one, to change its caption or delete it. */
export function WorkPhotoScreen() {
  const { id, uri, width, height } = useLocalSearchParams<Params>();
  const saved = useMyProfessional(id !== 'new').data?.workPhotos.find((p) => p.id === id);
  const adding = id === 'new';
  const add = useAddWorkPhoto();
  const setCaptionOf = useSetWorkPhotoCaption();
  const remove = useDeleteWorkPhoto();
  const [typed, setTyped] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const caption = typed ?? saved?.caption ?? '';
  const busy = add.isPending || setCaptionOf.isPending || remove.isPending;
  const error = add.error ?? setCaptionOf.error ?? remove.error;
  const source = adding ? uri : saved?.url;

  const done = { onSuccess: () => router.back() };
  function save() {
    if (adding && uri) add.mutate({ uri, width: Number(width), height: Number(height), caption: caption.trim() }, done);
    else setCaptionOf.mutate({ id, caption: caption.trim() }, done);
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.sm }}>
          {error && (
            <AppText variant="small" color={colors.danger} center>
              {error.message}
            </AppText>
          )}
          <Button
            label={adding ? 'Publicar no perfil' : 'Salvar'}
            icon={Check}
            onPress={save}
            disabled={!source || remove.isPending}
            loading={add.isPending || setCaptionOf.isPending}
          />
        </View>
      }
    >
      <Header title={adding ? 'Nova foto' : 'Editar foto'} />
      <Sticker color={colors.ink}>
        <Image
          source={source ? { uri: source } : undefined}
          contentFit="contain"
          accessibilityLabel="Foto do trabalho"
          style={{ width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.ink }}
        />
      </Sticker>
      <TextField
        label="Legenda (opcional)"
        placeholder="Pintura de sala, 2 dias"
        value={caption}
        onChangeText={setTyped}
        maxLength={WORK_PHOTO_CAPTION_MAX}
        hint="O que foi feito e quanto tempo levou."
      />
      {adding ? (
        <Sticker
          shadow={false}
          color={colors.yellowSoft}
          contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}
        >
          <ShieldCheck size={24} color={colors.ink} strokeWidth={2.5} />
          <AppText variant="small" style={{ flex: 1 }}>
            Envie só trabalhos feitos por você. Não mostre rosto, endereço ou placa de carro sem autorização, nem crianças.
          </AppText>
        </Sticker>
      ) : (
        <Button label="Apagar foto" variant="dangerOutline" icon={Trash2} onPress={() => setConfirming(true)} disabled={busy || !saved} />
      )}
      <ConfirmModal
        visible={confirming}
        title="Apagar esta foto?"
        message="Ela sai do seu perfil na hora."
        confirmLabel="Apagar foto"
        onConfirm={() => {
          setConfirming(false);
          remove.mutate(id, done);
        }}
        onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}
