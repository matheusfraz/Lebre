import { MAX_WORK_PHOTOS } from '@lebre/shared';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable } from 'react-native';
import { AppText, ErrorState, Header, Loading, Screen } from '@/components';
import { PHOTO_PICKER_OPTIONS } from '@/lib/photo-picker';
import { colors, radius, spacing } from '@/theme';
import { useMyProfessional } from '../api';
import { WorkPhotoGrid } from '../components/WorkPhotoGrid';

/** Perfil > Trabalhos feitos: my photos, up to MAX_WORK_PHOTOS. A tap on one changes its caption or deletes it. */
export function WorkPhotosScreen() {
  const { data, isLoading, error, refetch } = useMyProfessional();
  const [opening, setOpening] = useState(false);
  const photos = data?.workPhotos ?? [];

  async function pick() {
    if (opening) return;
    setOpening(true);
    const result = await ImagePicker.launchImageLibraryAsync(PHOTO_PICKER_OPTIONS).finally(() => setOpening(false));
    if (result.canceled) return;
    const { uri, width, height } = result.assets[0];
    router.push({ pathname: '/pro/work-photos/[id]', params: { id: 'new', uri, width, height } });
  }

  return (
    <Screen>
      <Header title="Trabalhos feitos" />
      {isLoading ? (
        <Loading />
      ) : !data ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <>
          <AppText color={colors.muted}>
            {photos.length
              ? `${photos.length} de ${MAX_WORK_PHOTOS} fotos. Toque em uma para mudar a legenda ou apagar.`
              : 'Mostre o que você já fez. As fotos aparecem no seu perfil, para quem procura um profissional.'}
          </AppText>
          <WorkPhotoGrid
            photos={photos}
            actionLabel="Editar foto"
            onPress={(i) => router.push({ pathname: '/pro/work-photos/[id]', params: { id: photos[i].id } })}
          >
            {photos.length < MAX_WORK_PHOTOS && (
              <Pressable
                onPress={pick}
                accessibilityRole="button"
                accessibilityState={{ busy: opening }}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 160,
                  borderRadius: radius.md,
                  borderWidth: 2,
                  borderStyle: 'dashed',
                  borderColor: colors.control,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: spacing.sm,
                  padding: spacing.md,
                  backgroundColor: colors.white,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                {opening ? <ActivityIndicator color={colors.ink} /> : <Camera size={30} color={colors.ink} strokeWidth={2.5} />}
                <AppText variant="label" center>
                  Adicionar foto
                </AppText>
              </Pressable>
            )}
          </WorkPhotoGrid>
          {photos.length >= MAX_WORK_PHOTOS && (
            <AppText variant="small" color={colors.muted}>
              Você já tem {MAX_WORK_PHOTOS} fotos. Para colocar outra, apague uma delas.
            </AppText>
          )}
        </>
      )}
    </Screen>
  );
}
