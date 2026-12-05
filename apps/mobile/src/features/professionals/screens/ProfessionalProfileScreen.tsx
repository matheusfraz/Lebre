import { router, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, Heart, MessageSquareText, Star } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Avatar, Badge, Button, ErrorState, Header, IconButton, Loading, Screen, SectionHeader, Sticker } from '@/components';
import { formatRating, timeAgo } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useProfessional } from '../api';

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Sticker style={{ flex: 1 }} contentStyle={{ paddingVertical: spacing.md, alignItems: 'center' }}>
      <AppText variant="h2">{value}</AppText>
      <AppText variant="small" color={colors.muted} center numberOfLines={1}>
        {label}
      </AppText>
    </Sticker>
  );
}

export function ProfessionalProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: pro, isLoading, error, refetch } = useProfessional(id);
  const [favorite, setFavorite] = useState(false);

  if (isLoading) return <Screen><Header /><Loading /></Screen>;
  if (error || !pro) return <Screen><Header /><ErrorState error={error} onRetry={() => refetch()} /></Screen>;

  const busy = pro.status === 'BUSY';
  const isNew = !pro.metrics || pro.metrics.ratingCount === 0;
  const mainCategory = pro.categories[0]?.category;
  const since = new Date(pro.createdAt).getFullYear();

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.sm }}>
          <Button
            label={busy ? 'Agenda cheia no momento' : 'Pedir orçamento'}
            icon={MessageSquareText}
            disabled={busy}
            onPress={() => router.push({ pathname: '/orders/new', params: { professionalId: pro.userId, categoryId: mainCategory?.id, name: pro.name ?? '' } })}
          />
          {busy && (
            <AppText variant="small" color={colors.muted} center>
              Este profissional atingiu o limite de serviços. Você pode pedir orçamentos para outros da região.
            </AppText>
          )}
        </View>
      }
    >
      <Header right={<IconButton icon={Heart} label="Favoritar" onPress={() => setFavorite((f) => !f)} iconColor={favorite ? colors.danger : colors.ink} />} />

      <Sticker color={colors.purple} contentStyle={{ padding: spacing.xl, alignItems: 'center', gap: spacing.md }}>
        <Avatar name={pro.name} photoUrl={pro.photoUrl} size={104} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AppText variant="h1" color={colors.white}>
              {pro.name}
            </AppText>
            {pro.verifiedAt && <BadgeCheck size={26} color={colors.ink} fill={colors.yellow} strokeWidth={2} />}
          </View>
          <AppText color={colors.purpleSoft}>
            {pro.categories.map((c) => c.category.name).join(' · ')} · {pro.city}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Badge label={busy ? 'Ocupado' : 'Disponível'} color={busy ? colors.category.coral : colors.category.mint} dotColor={busy ? colors.danger : colors.success} />
          {isNew && <Badge label="Novo no Lebre" color={colors.yellow} />}
          {pro.verifiedAt && <Badge label="Documentos verificados" color={colors.white} />}
        </View>
      </Sticker>

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Stat value={isNew ? '—' : formatRating(pro.metrics!.adjustedRating)} label={isNew ? 'Sem notas' : `${pro.metrics!.ratingCount} notas`} />
        <Stat value={String(pro.completedBookings)} label="Serviços" />
        <Stat value={String(since)} label="Desde" />
      </View>

      {pro.description && (
        <>
          <SectionHeader title="Sobre" />
          <AppText>{pro.description}</AppText>
        </>
      )}

      <SectionHeader title="Avaliações" />
      {pro.reviews.length === 0 ? (
        <AppText color={colors.muted}>Ainda sem avaliações. Profissionais novos aparecem para você com o selo “Novo no Lebre”.</AppText>
      ) : (
        pro.reviews.map((r, i) => (
          <Sticker key={i} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <AppText variant="h3">{r.author.name ?? 'Cliente'}</AppText>
              <AppText variant="small" color={colors.muted}>
                {timeAgo(r.createdAt)}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', gap: 2 }}>
              {Array.from({ length: 5 }, (_, s) => (
                <Star key={s} size={16} color={colors.ink} fill={s < r.stars ? colors.yellow : colors.white} strokeWidth={2} />
              ))}
            </View>
            {r.comment && <AppText>{r.comment}</AppText>}
          </Sticker>
        ))
      )}
    </Screen>
  );
}
