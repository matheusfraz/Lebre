import { CLIENT_RATING_MIN_REVIEWS, REVIEW_WINDOW_DAYS } from '@lebre/shared';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { BadgeCheck, Briefcase, Camera, ChevronRight, EyeOff, Sparkles, CreditCard, LogOut, MapPin, Pencil, Phone, Star, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { AppText, Avatar, Badge, IconButton, Screen, SectionHeader, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { useMyProfessional } from '@/features/professionals/api';
import { CategoryIcons } from '@/features/professionals/components/CategoryIcons';
import { ReviewCard } from '@/features/professionals/components/ReviewCard';
import { env } from '@/lib/env';
import { formatRating, maskPhoneBR } from '@/lib/format';
import { border, colors, radius, shadowOffset, spacing } from '@/theme';
import { defaultAddressOf, useAddresses, useMyReviews, useUpdatePhoto } from '../api';

const AVATAR = 112;

/** One figure of the stats strip; the strip itself is a single sticker split by thick lines. */
function Stat({ value, label, icon: Icon, first }: { value: string; label: string; icon?: LucideIcon; first?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingVertical: spacing.md, borderLeftWidth: first ? 0 : border.width, borderColor: border.color }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {Icon && <Icon size={18} color={colors.ink} fill={colors.yellow} strokeWidth={2.5} />}
        <AppText variant="h2">{value}</AppText>
      </View>
      <AppText variant="small" color={colors.muted} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/** A line of the account list: rows share one sticker, split by thin rules. */
function AccountRow({ icon: Icon, label, detail, onPress, first, tint = colors.yellow }: { icon: LucideIcon; label: string; detail?: string; onPress: () => void; first?: boolean; tint?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderTopWidth: first ? 0 : 2, borderColor: colors.gridLine, backgroundColor: pressed ? colors.lavender : 'transparent' })}
    >
      <View style={{ width: 40, height: 40, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={20} color={colors.ink} strokeWidth={2.5} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="h3">{label}</AppText>
        {detail && (
          <AppText variant="small" color={colors.muted}>
            {detail}
          </AppText>
        )}
      </View>
      <ChevronRight size={22} color={colors.ink} />
    </Pressable>
  );
}

/** My own profile, laid out like the profile other people see, plus the account rows. */
export function ProfileScreen() {
  const { me, signOut } = useSession();
  const pro = me?.professional;
  const working = !!pro?.subscriptionActive;
  const updatePhoto = useUpdatePhoto();
  const myPro = useMyProfessional(!!pro);
  const reviews = useMyReviews();
  // Only the city and state of the default address, never the street: others see this profile.
  // The address picked on the home screen is only where the person is looking now, so it does not change this.
  const home = defaultAddressOf(useAddresses().data);
  const city = home ? [home.city, home.state].filter(Boolean).join(', ') : myPro.data?.city;
  const categories = myPro.data?.categories.map((c) => c.category) ?? [];
  const busy = myPro.data?.status === 'BUSY';
  // The gallery can take a moment to open: the spinner shows the tap was received.
  const [opening, setOpening] = useState(false);

  async function pickPhoto() {
    if (opening || updatePhoto.isPending) return;
    setOpening(true);
    // No allowsEditing: on iOS the crop step uses the old system picker, much slower to open.
    // The avatar is drawn with "cover", so any photo fits.
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 }).finally(() => setOpening(false));
    if (result.canceled) return;
    updatePhoto.mutate(result.assets[0].uri, {
      onError: () => Alert.alert('Não foi possível trocar a foto', 'Tente de novo em instantes.'),
    });
  }

  // Professionals show the ranking rating of their work; clients their rating as a client (stars only, shown from 3 ratings).
  const asClient = reviews.data?.asClient;
  const ratingCount = pro ? (myPro.data?.metrics?.ratingCount ?? 0) : (asClient?.count ?? 0);
  const ratingValue = pro ? myPro.data?.metrics?.adjustedRating : asClient?.average;
  const workReviews = reviews.data?.reviews.filter((r) => r.about !== 'CLIENT') ?? [];
  const clientReviews = reviews.data?.reviews.filter((r) => r.about === 'CLIENT') ?? [];
  const waiting = reviews.data?.waiting ?? 0;

  return (
    <Screen onRefresh={() => Promise.all([reviews.refetch(), pro ? myPro.refetch() : null])} refreshing={reviews.isRefetching || myPro.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="h1">Perfil</AppText>
        <IconButton icon={Pencil} label="Editar perfil" size={48} onPress={() => router.push('/profile/edit')} />
      </View>

      {/* The photo sits half outside the card, stuck on its top edge. */}
      <View style={{ paddingTop: AVATAR / 2 }}>
        <Sticker color={colors.purple} contentStyle={{ paddingTop: AVATAR / 2 + spacing.md, paddingBottom: spacing.xl, paddingHorizontal: spacing.lg, alignItems: 'center', gap: spacing.md }}>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="display" color={colors.white} center numberOfLines={2} style={{ flexShrink: 1 }}>
                {me?.name ?? 'Sem nome'}
              </AppText>
              {pro?.verifiedAt && <BadgeCheck size={28} color={colors.ink} fill={colors.yellow} strokeWidth={2} accessibilityLabel="Documentos verificados" />}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.lg, rowGap: 4 }}>
              {city && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MapPin size={15} color={colors.purpleSoft} strokeWidth={2.5} />
                  <AppText variant="small" color={colors.purpleSoft} style={{ fontWeight: '700' }}>
                    {city}
                  </AppText>
                </View>
              )}
              {me?.phone && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Phone size={15} color={colors.purpleSoft} strokeWidth={2.5} />
                  <AppText variant="small" color={colors.purpleSoft} style={{ fontWeight: '700' }}>
                    {maskPhoneBR(me.phone)}
                  </AppText>
                </View>
              )}
            </View>
          </View>

          {pro && (
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center', paddingVertical: 2 }}>
              <Badge label="Profissional" color={colors.yellow} icon={Briefcase} />
              {myPro.data && <Badge label={busy ? 'Ocupado' : 'Disponível'} color={busy ? colors.category.coral : colors.category.mint} dotColor={busy ? colors.danger : colors.success} />}
            </View>
          )}

          {categories.length > 0 && (
            <View style={{ alignSelf: 'stretch', borderTopWidth: 2, borderColor: colors.purpleDark, paddingTop: spacing.md }}>
              <CategoryIcons categories={categories} labelColor={colors.white} center />
            </View>
          )}
        </Sticker>

        <Pressable
          onPress={pickPhoto}
          accessibilityRole="button"
          accessibilityLabel={me?.photoUrl ? 'Trocar foto de perfil' : 'Adicionar foto de perfil'}
          style={{ position: 'absolute', top: 0, alignSelf: 'center' }}
        >
          <View style={{ position: 'absolute', top: shadowOffset, left: shadowOffset, width: AVATAR, height: AVATAR, borderRadius: radius.lg, backgroundColor: colors.ink }} />
          <Avatar name={me?.name} photoUrl={me?.photoUrl} size={AVATAR} />
          <View
            style={{ position: 'absolute', right: -10, bottom: -10, width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, borderColor: colors.ink, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' }}
          >
            {opening || updatePhoto.isPending ? <ActivityIndicator size="small" color={colors.ink} /> : <Camera size={19} color={colors.ink} strokeWidth={2.5} />}
          </View>
        </Pressable>
      </View>

      <Sticker contentStyle={{ flexDirection: 'row' }}>
        {pro ? (
          <Stat first icon={ratingCount ? Star : undefined} value={ratingCount && ratingValue != null ? formatRating(ratingValue) : '—'} label={ratingCount ? `${ratingCount} ${ratingCount === 1 ? 'nota' : 'notas'}` : 'Sem notas'} />
        ) : (
          <Stat first icon={ratingValue != null ? Star : Sparkles} value={ratingValue != null ? formatRating(ratingValue) : 'Novo'} label={ratingValue != null ? 'Sua nota' : 'no Lebre'} />
        )}
        {pro ? (
          <>
            <Stat value={String(myPro.data?.completedBookings ?? '—')} label="Serviços" />
            <Stat value={myPro.data ? String(new Date(myPro.data.createdAt).getFullYear()) : '—'} label="No Lebre desde" />
          </>
        ) : (
          <Stat value={String(asClient?.count ?? '—')} label="Avaliações" />
        )}
      </Sticker>

      {pro && (
        <>
          <SectionHeader title="Sobre" />
          {myPro.data?.description ? (
            <Sticker color={colors.yellowSoft} contentStyle={{ padding: spacing.lg }}>
              <AppText>{myPro.data.description}</AppText>
            </Sticker>
          ) : (
            <Pressable onPress={() => router.push('/profile/edit')} accessibilityRole="button">
              <View style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: colors.ink, borderRadius: radius.lg, padding: spacing.lg, gap: 4 }}>
                <AppText variant="h3">Conte sobre o seu trabalho</AppText>
                <AppText variant="small" color={colors.muted}>
                  Clientes escolhem melhor quando sabem há quanto tempo você trabalha e o que mais faz.
                </AppText>
              </View>
            </Pressable>
          )}
        </>
      )}

      {pro && (
        <>
          <SectionHeader title={workReviews.length ? `Avaliações (${reviews.data?.count ?? workReviews.length})` : 'Avaliações'} />
          {workReviews.length ? (
            workReviews.map((r, i) => <ReviewCard key={i} review={r} />)
          ) : (
            <AppText color={colors.muted}>Suas avaliações aparecem aqui depois dos primeiros serviços.</AppText>
          )}
        </>
      )}

      {waiting > 0 && (
        <Sticker color={colors.purpleSoft} contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <EyeOff size={22} color={colors.ink} strokeWidth={2.5} />
          <AppText variant="small" style={{ flex: 1 }}>
            {waiting === 1 ? 'Uma avaliação sobre você aparece' : `${waiting} avaliações sobre você aparecem`} quando você avaliar também, ou em até {REVIEW_WINDOW_DAYS} dias.
          </AppText>
        </Sticker>
      )}

      {/* Everyone is also rated as a client, with stars only. */}
      <SectionHeader title="Sua nota como cliente" />
      <Sticker color={colors.yellowSoft} contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {asClient?.average != null ? (
            <>
              <View style={{ flexDirection: 'row', gap: 2 }}>
                {Array.from({ length: 5 }, (_, s) => (
                  <Star key={s} size={20} color={colors.ink} fill={s < Math.round(asClient.average!) ? colors.yellow : colors.white} strokeWidth={2} />
                ))}
              </View>
              <AppText variant="h3">
                {formatRating(asClient.average)} ({asClient.count} {asClient.count === 1 ? 'nota' : 'notas'})
              </AppText>
            </>
          ) : (
            <Badge label="Novo no Lebre" color={colors.purpleSoft} icon={Sparkles} />
          )}
        </View>
        <AppText variant="small">
          {asClient?.average != null
            ? 'Os profissionais veem essa média antes de mandar um orçamento. Eles dão só estrelas, sem comentário.'
            : `Depois de ${CLIENT_RATING_MIN_REVIEWS} serviços avaliados, os profissionais passam a ver a sua média. Até lá aparece "Novo no Lebre".`}
        </AppText>
      </Sticker>
      {!pro && clientReviews.map((r, i) => <ReviewCard key={i} review={r} />)}

      <SectionHeader title="Conta" />
      <Sticker>
        {/* "Trabalho" has its own tab, so it is not repeated here. */}
        {working ? (
          <AccountRow first icon={CreditCard} label="Assinatura" detail={`Plano ${pro.plan === 'PLUS' ? 'Plus' : 'Padrão'}`} onPress={() => router.push('/pro/subscription')} />
        ) : pro ? (
          <AccountRow first icon={Briefcase} label="Assinatura inativa" detail="Reative para voltar a receber pedidos" onPress={() => router.push('/pro/subscription')} />
        ) : (
          <AccountRow first icon={Briefcase} label="Quero trabalhar no Lebre" detail="4 meses grátis para profissionais" onPress={() => router.push('/pro/become')} />
        )}
        {/* The number clients call: professionals confirm it by SMS before verifying their documents. */}
        {pro && (
          <AccountRow
            icon={me?.phoneVerifiedAt ? BadgeCheck : Phone}
            label={me?.phoneVerifiedAt ? 'Celular confirmado' : 'Confirmar celular'}
            detail={me?.phoneVerifiedAt ? maskPhoneBR(me.phone ?? '') : 'Por SMS, antes de verificar seus documentos'}
            onPress={() => router.push('/pro/phone')}
          />
        )}
        <AccountRow
          icon={LogOut}
          label="Sair"
          tint={colors.white}
          onPress={async () => {
            await signOut();
            router.replace('/welcome');
          }}
        />
      </Sticker>
      {env.demo && (
        <AppText variant="small" color={colors.muted} center>
          Modo demonstração: dados de exemplo, nada é salvo.
        </AppText>
      )}
    </Screen>
  );
}
