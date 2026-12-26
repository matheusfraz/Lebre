import { cityLabel, CLIENT_RATING_MIN_REVIEWS, FREE_UNTIL_LABEL, PHONE_SMS_VERIFICATION, type MeProfessional } from '@lebre/shared';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  Ban,
  BadgeCheck,
  Briefcase,
  Clock,
  EyeOff,
  IdCard,
  CreditCard,
  LogOut,
  Pencil,
  Phone,
  Trash2,
  XCircle,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Badge, ConfirmModal, FittedText, ListCard, SectionHeader, Sticker, TabPage } from '@/components';
import { useSession } from '@/features/auth/session';
import { useMyProfessional } from '@/features/professionals/api';
import { clientNewHint, type ProfileRating } from '@/features/professionals/components/ProfileStats';
import { ReviewCard } from '@/features/professionals/components/ReviewCard';
import { paymentsOffered } from '@/features/subscription/availability';
import { dayMonth, shortDate } from '@/features/subscription/dates';
import { env } from '@/lib/env';
import { maskPhoneBR } from '@/lib/format';
import { PHOTO_PICKER_OPTIONS } from '@/lib/photo-picker';
import { colors, radius, spacing } from '@/theme';
import { defaultAddressOf, useAddresses, useMyReviews, useUpdatePhoto } from '../api';
import { AccountRow } from '../components/AccountRow';
import { MyProfileCard } from '../components/MyProfileCard';
import { ProfileNumbers } from '../components/ProfileNumbers';

/** Reviews on the page before "Ver todas". */
const REVIEWS_SHOWN = 2;

/** The verification row of a professional not approved yet, by the state of the documents sent. */
function verificationRow(pro: MeProfessional | null | undefined): { icon: LucideIcon; label: string; detail: string; tint: string } | null {
  if (!pro || pro.verifiedAt) return null;
  switch (pro.verification?.status) {
    case 'PENDING':
      return { icon: Clock, label: 'Documentos em análise', detail: 'Avisamos você quando terminar', tint: colors.purpleSoft };
    case 'REJECTED':
      return { icon: XCircle, label: 'Verificação recusada', detail: 'Veja o motivo e envie de novo', tint: colors.category.coral };
    default:
      return { icon: IdCard, label: 'Verificar identidade', detail: 'CPF, documento e selfie, para receber pedidos', tint: colors.yellow };
  }
}

/** My own profile: what other people see on it, my ratings, and the account rows. */
export function ProfileScreen() {
  const { me, signOut } = useSession();
  const pro = me?.professional;
  const working = !!pro?.working;
  const verification = verificationRow(pro);
  // Free period ending without a card: a notice from 30 days before (pushes go out 30, 7 and 1 day before too).
  const daysToCard =
    pro?.verifiedAt && pro.cardRequiredBy ? Math.ceil((new Date(pro.cardRequiredBy).getTime() - Date.now()) / 86_400_000) : null;
  const cardNotice = daysToCard !== null && daysToCard > 0 && daysToCard <= 30 && paymentsOffered;
  const updatePhoto = useUpdatePhoto();
  const myPro = useMyProfessional(!!pro);
  const reviews = useMyReviews();
  // A professional shows the city they serve ("Atende em Leopoldina, MG"), picked on the professional profile.
  // Otherwise only the city and state of the default address, never the street: others see this profile.
  // The address picked on the home screen is only where the person is looking now, so it changes neither.
  const home = defaultAddressOf(useAddresses().data);
  const city = pro ? myPro.data && `Atende em ${cityLabel(myPro.data.city, myPro.data.state)}` : home && cityLabel(home.city, home.state);
  const categories = myPro.data?.categories.map((c) => c.category) ?? [];
  const busy = myPro.data?.status === 'BUSY';
  // The gallery can take a moment to open: the spinner shows the tap was received.
  const [opening, setOpening] = useState(false);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);

  async function pickPhoto() {
    if (opening || updatePhoto.isPending) return;
    setOpening(true);
    // No allowsEditing: on iOS the crop step uses the old system picker, much slower to open.
    // The avatar is drawn with "cover", so any photo fits.
    const result = await ImagePicker.launchImageLibraryAsync(PHOTO_PICKER_OPTIONS).finally(() => setOpening(false));
    if (result.canceled) return;
    updatePhoto.mutate(result.assets[0], {
      onError: () => Alert.alert('Não foi possível trocar a foto', 'Tente de novo em instantes.'),
    });
  }

  async function leave() {
    setConfirmingSignOut(false);
    await signOut();
    router.replace('/welcome');
  }

  // Professionals show the average rating of their work; clients their rating as a client (stars only, shown from 3 ratings).
  const asClient = reviews.data?.asClient;
  const ratingCount = pro ? (myPro.data?.metrics?.ratingCount ?? 0) : (asClient?.count ?? 0);
  const ratingValue = pro ? myPro.data?.metrics?.averageRating : asClient?.average;
  const workReviews = reviews.data?.reviews.filter((r) => r.about !== 'CLIENT') ?? [];
  const clientReviews = reviews.data?.reviews.filter((r) => r.about === 'CLIENT') ?? [];
  const waiting = reviews.data?.waiting ?? 0;
  const clientRatingRow: ProfileRating = {
    as: 'CLIENT',
    average: asClient?.average ?? null,
    count: asClient?.count ?? 0,
    newHint: clientNewHint(asClient?.count ?? 0),
    kept: reviews.data?.clientKeptPercent ?? null,
  };
  const workRating: ProfileRating = {
    as: 'PROFESSIONAL',
    average: ratingCount && ratingValue != null ? ratingValue : null,
    count: ratingCount,
    newHint: 'ainda sem notas',
    kept: myPro.data?.keptPercent ?? null,
  };
  const done = myPro.data?.completedBookings ?? 0;
  const joined = pro ? myPro.data?.createdAt : me?.createdAt;
  const allReviews = pro ? workReviews : clientReviews;
  const [showAll, setShowAll] = useState(false);
  const shownReviews = showAll ? allReviews : allReviews.slice(0, REVIEWS_SHOWN);
  const reviewsAction = allReviews.length > REVIEWS_SHOWN ? (showAll ? 'Ver menos' : 'Ver todas') : undefined;

  return (
    <TabPage
      page="profile"
      title="Perfil"
      hare={false}
      overlap={98}
      action={<EditButton />}
      onRefresh={() => Promise.all([reviews.refetch(), pro ? myPro.refetch() : null])}
      refreshing={reviews.isRefetching || myPro.isRefetching}
    >
      <MyProfileCard
        name={me?.name ?? null}
        photoUrl={me?.photoUrl ?? null}
        city={city ?? null}
        phone={me?.phone ? maskPhoneBR(me.phone) : null}
        verified={!!pro?.verifiedAt}
        categories={categories}
        onPhotoPress={pickPhoto}
        photoBusy={opening || updatePhoto.isPending}
        badges={
          pro ? (
            <>
              <Badge label="Profissional" color={colors.yellowSoft} icon={Briefcase} />
              {myPro.data && (
                <Badge
                  label={busy ? 'Ocupado' : 'Disponível'}
                  color={busy ? colors.category.coral : colors.category.mint}
                  dotColor={busy ? colors.danger : colors.success}
                />
              )}
            </>
          ) : (
            <Badge label="Cliente" color={colors.white} />
          )
        }
      />

      <ProfileNumbers work={pro ? workRating : null} client={clientRatingRow} done={done} since={joined ?? null} />
      <AppText variant="small" color={colors.muted}>
        {asClient?.average != null
          ? 'Os profissionais veem a sua nota como cliente antes de mandar um orçamento. Eles dão só estrelas, sem comentário.'
          : `Depois de ${CLIENT_RATING_MIN_REVIEWS} serviços avaliados, os profissionais passam a ver a sua média como cliente. Até lá aparece "Novo no Lebre".`}
      </AppText>

      {pro && (
        <>
          <SectionHeader title="Sobre" />
          {myPro.data?.description ? (
            <Sticker shadow={false} color={colors.yellowSoft} contentStyle={{ padding: spacing.lg }}>
              <AppText>{myPro.data.description}</AppText>
            </Sticker>
          ) : (
            <Pressable onPress={() => router.push('/profile/edit')} accessibilityRole="button">
              <View
                style={{
                  borderWidth: 2,
                  borderStyle: 'dashed',
                  borderColor: colors.ink,
                  borderRadius: radius.lg,
                  padding: spacing.lg,
                  gap: 4,
                }}
              >
                <AppText variant="h3">Conte sobre o seu trabalho</AppText>
                <AppText variant="small" color={colors.muted}>
                  Clientes escolhem melhor quando sabem há quanto tempo você trabalha e o que mais faz.
                </AppText>
              </View>
            </Pressable>
          )}
        </>
      )}

      {(pro || clientReviews.length > 0) && (
        <>
          <SectionHeader
            title={pro && workReviews.length ? `Avaliações (${reviews.data?.count ?? workReviews.length})` : 'Avaliações'}
            action={reviewsAction}
            onAction={() => setShowAll(!showAll)}
          />
          {shownReviews.length ? (
            shownReviews.map((r, i) => <ReviewCard key={i} review={r} />)
          ) : (
            <AppText color={colors.muted}>Suas avaliações aparecem aqui depois dos primeiros serviços.</AppText>
          )}
        </>
      )}

      {waiting > 0 && (
        <Sticker
          shadow={false}
          color={colors.purpleSoft}
          contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
        >
          <EyeOff size={22} color={colors.ink} strokeWidth={2.5} />
          <AppText variant="small" style={{ flex: 1 }}>
            {waiting === 1 ? 'Uma avaliação sobre você aparece' : `${waiting} avaliações sobre você aparecem`} quando você concluir o
            serviço, em Agendados.
          </AppText>
        </Sticker>
      )}

      {cardNotice && (
        <Pressable onPress={() => router.push('/pro/payment')} accessibilityRole="button">
          <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, gap: 4 }}>
            <AppText variant="h3">Seu período grátis acaba {daysToCard === 1 ? 'amanhã' : `em ${daysToCard} dias`}</AppText>
            <AppText variant="small">
              Escolha como pagar a assinatura para continuar aparecendo para os clientes e recebendo pedidos depois de {FREE_UNTIL_LABEL}.
              Toque aqui.
            </AppText>
          </Sticker>
        </Pressable>
      )}

      {pro?.pixDue && paymentsOffered && (
        <Pressable onPress={() => router.push('/pro/pix')} accessibilityRole="button">
          <Sticker color={pro.pixDue.overdue ? colors.category.coral : colors.yellow} contentStyle={{ padding: spacing.lg, gap: 4 }}>
            <AppText variant="h3">{pro.pixDue.overdue ? 'Seu Pix da assinatura venceu' : 'Seu Pix da assinatura está pronto'}</AppText>
            <AppText variant="small">
              {pro.pixDue.overdue
                ? working
                  ? 'Pague logo para não parar de receber pedidos. Toque aqui.'
                  : 'Pague para voltar a receber pedidos. Toque aqui.'
                : `Vence em ${shortDate(pro.pixDue.dueDate)}. Toque aqui para pagar.`}
            </AppText>
          </Sticker>
        </Pressable>
      )}

      <SectionHeader title="Conta" />
      <ListCard>
        {/* Before the approval: the verification (documents, then "em análise", or refused with "envie de novo"). */}
        {verification && (
          <AccountRow
            icon={verification.icon}
            label={verification.label}
            detail={verification.detail}
            tint={verification.tint}
            onPress={() => router.push('/pro/verification')}
          />
        )}
        {/* "Trabalho" has its own tab, so it is not repeated here. The card only comes after the approval. */}
        {verification ? null : working ? (
          <AccountRow
            icon={CreditCard}
            label="Assinatura"
            detail={
              pro.accessUntil ? `Cancelada, ativo até ${dayMonth(pro.accessUntil, -1)}` : `Plano ${pro.plan === 'PLUS' ? 'Plus' : 'Padrão'}`
            }
            onPress={() => router.push('/pro/subscription')}
          />
        ) : pro ? (
          <AccountRow
            icon={Briefcase}
            label="Assinatura inativa"
            detail="Pague para voltar a receber pedidos"
            onPress={() => router.push('/pro/subscription')}
          />
        ) : (
          <AccountRow
            icon={Briefcase}
            label="Quero trabalhar no Lebre"
            detail={`Grátis até ${FREE_UNTIL_LABEL} para profissionais`}
            onPress={() => router.push('/pro/become')}
          />
        )}
        {/* The number clients call: professionals confirm it by SMS before verifying their documents (while SMS is on). */}
        {pro && PHONE_SMS_VERIFICATION && (
          <AccountRow
            icon={me?.phoneVerifiedAt ? BadgeCheck : Phone}
            label={me?.phoneVerifiedAt ? 'Celular confirmado' : 'Confirmar celular'}
            detail={me?.phoneVerifiedAt ? maskPhoneBR(me.phone ?? '') : 'Por SMS, antes de verificar seus documentos'}
            onPress={() => router.push('/pro/phone')}
          />
        )}
        {/* People blocked from the "⋯" menu of their profile, each with "Desbloquear". */}
        <AccountRow icon={Ban} label="Usuários bloqueados" tint={colors.category.lilac} onPress={() => router.push('/profile/blocked')} />
        <AccountRow icon={LogOut} label="Sair" tint={colors.category.coral} onPress={() => setConfirmingSignOut(true)} />
        {/* Required by the app stores: the screen says what is erased and asks for a typed confirmation. */}
        <AccountRow
          icon={Trash2}
          label="Excluir conta"
          detail="Apaga a conta e os seus dados"
          tint={colors.category.coral}
          onPress={() => router.push('/profile/delete')}
        />
      </ListCard>
      <ConfirmModal
        visible={confirmingSignOut}
        title="Sair da conta?"
        message="Para ver seus pedidos e conversas de novo, você vai precisar entrar outra vez."
        confirmLabel="Sair"
        onConfirm={leave}
        onCancel={() => setConfirmingSignOut(false)}
      />
      {env.demo && (
        <AppText variant="small" color={colors.muted} center>
          Modo demonstração: dados de exemplo, nada é salvo.
        </AppText>
      )}
    </TabPage>
  );
}

function EditButton() {
  return (
    <Pressable
      onPress={() => router.push('/profile/edit')}
      accessibilityRole="button"
      accessibilityLabel="Editar perfil"
      hitSlop={8}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: colors.white,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Pencil size={15} color={colors.ink} strokeWidth={2.5} />
      <FittedText variant="label">Editar</FittedText>
    </Pressable>
  );
}
