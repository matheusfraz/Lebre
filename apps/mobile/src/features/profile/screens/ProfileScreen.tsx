import { cityLabel, FREE_UNTIL_LABEL, MAX_WORK_PHOTOS, PHONE_SMS_VERIFICATION, type MeProfessional } from '@lebre/shared';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  Ban,
  BadgeCheck,
  Briefcase,
  Camera,
  Clock,
  EyeOff,
  Flag,
  IdCard,
  CreditCard,
  LogOut,
  Mail,
  Pencil,
  Phone,
  Star,
  Trash2,
  UserRound,
  XCircle,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Badge, ConfirmModal, FittedText, ListCard, SectionHeader, Sticker, TabPage, Tappable } from '@/components';
import { useSuspension } from '@/features/account/api';
import { useSession } from '@/features/auth/session';
import { writeToSupport } from '@/features/feedback/support';
import { useMyProfessional } from '@/features/professionals/api';
import { WorkPhotos } from '@/features/professionals/components/WorkPhotos';
import { paymentsOffered } from '@/features/subscription/availability';
import { dayMonth, shortDate } from '@/features/subscription/dates';
import { env } from '@/lib/env';
import { maskPhoneBR } from '@/lib/format';
import { PHOTO_PICKER_OPTIONS } from '@/lib/photo-picker';
import { colors, radius, spacing } from '@/theme';
import { defaultAddressOf, useAddresses, useMyReviews, usePublicProfile, useUpdatePhoto } from '../api';
import { AccountRow } from '../components/AccountRow';
import { ProfileAbout } from '../components/ProfileAbout';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { ProfileCard } from '../components/ProfileCard';
import { ProfileHeader } from '../components/ProfileHeader';
import { AsClientRow, ClientRatingNote, type ProfileRating } from '../components/ProfileNumbers';
import { PROFILE_OVERLAP } from '../components/ProfilePage';
import { ProfileReviews } from '../components/ProfileReviews';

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
  const cardNotice = daysToCard !== null && daysToCard > 0 && daysToCard <= 30;
  const updatePhoto = useUpdatePhoto();
  const suspension = useSuspension();
  const myPro = useMyProfessional(!!pro);
  const reviews = useMyReviews();
  // A professional shows the city they serve ("Atende em Leopoldina, MG"), picked on the professional profile.
  // Otherwise only the city and state of the default address, never the street: others see this profile.
  // The address picked on the home screen is only where the person is looking now, so it changes neither.
  const home = defaultAddressOf(useAddresses().data);
  const city = pro ? myPro.data && `Atende em ${cityLabel(myPro.data.city, myPro.data.state)}` : home && cityLabel(home.city, home.state);
  const categories = myPro.data?.categories.map((c) => c.category) ?? [];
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

  // Professionals show the average rating of their work; clients their rating as a client (stars only, shown once 3 people rated them).
  const asClient = reviews.data?.asClient;
  const ratingCount = pro ? (myPro.data?.metrics?.ratingCount ?? 0) : (asClient?.count ?? 0);
  const ratingValue = pro ? myPro.data?.metrics?.averageRating : asClient?.average;
  const workReviews = reviews.data?.reviews.filter((r) => r.about !== 'CLIENT') ?? [];
  const clientReviews = reviews.data?.reviews.filter((r) => r.about === 'CLIENT') ?? [];
  const waiting = reviews.data?.waiting ?? 0;
  const clientRatingRow: ProfileRating = {
    average: asClient?.average ?? null,
    count: asClient?.count ?? 0,
    kept: reviews.data?.clientKeptPercent ?? null,
  };
  const workRating: ProfileRating = {
    average: ratingCount && ratingValue != null ? ratingValue : null,
    count: ratingCount,
    kept: myPro.data?.keptPercent ?? null,
  };
  const rating = pro ? workRating : clientRatingRow;
  // Services a client hired are only on the profile other people see.
  const asOthersSee = usePublicProfile(pro || !me ? undefined : me.id);
  const done = (pro ? myPro.data?.completedBookings : asOthersSee.data?.completedAsClient) ?? null;
  const joined = pro ? myPro.data?.createdAt : me?.createdAt;

  return (
    <TabPage
      page="profile"
      title="Perfil"
      hare={false}
      overlap={PROFILE_OVERLAP}
      action={<EditButton />}
      below={
        <ProfileHeader
          name={me?.name ?? null}
          photoUrl={me?.photoUrl ?? null}
          verified={!!pro?.verifiedAt}
          city={city ?? null}
          since={joined ?? null}
          onPhotoPress={pickPhoto}
          photoBusy={opening || updatePhoto.isPending}
          badge={
            pro ? (
              <AvailabilityBadge status={suspension ? 'SUSPENDED' : myPro.data?.status} />
            ) : (
              <Badge label="Cliente" color={colors.white} />
            )
          }
        />
      }
      onRefresh={() => Promise.all([reviews.refetch(), pro ? myPro.refetch() : asOthersSee.refetch()])}
    >
      <ProfileCard professional={!!pro} rating={(pro ? myPro.data : reviews.data) && rating} done={done} categories={categories} />

      {pro && (
        <ProfileAbout description={myPro.data?.description}>
          <Pressable onPress={() => router.push('/profile/edit')} accessibilityRole="button">
            <View
              style={{
                borderWidth: 2,
                borderStyle: 'dashed',
                borderColor: colors.control,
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
        </ProfileAbout>
      )}

      {pro && myPro.data && (
        <WorkPhotos photos={myPro.data.workPhotos} onEdit={() => router.push('/pro/work-photos')}>
          <Pressable onPress={() => router.push('/pro/work-photos')} accessibilityRole="button">
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.lg,
                borderWidth: 2,
                borderStyle: 'dashed',
                borderColor: colors.control,
                borderRadius: radius.lg,
                padding: spacing.lg,
              }}
            >
              <Camera size={30} color={colors.ink} strokeWidth={2.5} />
              <View style={{ flex: 1, gap: 4 }}>
                <AppText variant="h3">Mostre seus trabalhos</AppText>
                <AppText variant="small" color={colors.muted}>
                  Coloque até {MAX_WORK_PHOTOS} fotos do que você já fez. Ajuda o cliente a escolher.
                </AppText>
              </View>
            </View>
          </Pressable>
        </WorkPhotos>
      )}

      {!pro && <ClientRatingNote rating={clientRatingRow} mine />}

      {(pro || clientReviews.length > 0) && (
        <ProfileReviews
          reviews={pro ? workReviews : clientReviews}
          count={rating.count}
          empty="Suas avaliações aparecem aqui depois dos primeiros serviços."
        >
          {pro && <AsClientRow rating={clientRatingRow} />}
        </ProfileReviews>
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
        <Tappable onPress={() => router.push('/pro/subscription')} accessibilityRole="button">
          <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, gap: 4 }}>
            <AppText variant="h3">Seu período grátis acaba {daysToCard === 1 ? 'amanhã' : `em ${daysToCard} dias`}</AppText>
            <AppText variant="small">
              Nada é cobrado sozinho. Para continuar recebendo pedidos depois de {FREE_UNTIL_LABEL}, veja as opções de assinatura. Toque
              aqui.
            </AppText>
          </Sticker>
        </Tappable>
      )}

      {pro?.pixDue && paymentsOffered && (
        <Tappable onPress={() => router.push('/pro/pix')} accessibilityRole="button">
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
        </Tappable>
      )}

      <SectionHeader title="Conta" />
      <ListCard>
        <AccountRow
          icon={UserRound}
          label="Meus dados"
          detail={me?.phone ? maskPhoneBR(me.phone) : 'Nome, celular e endereços'}
          onPress={() => router.push('/profile/edit')}
        />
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
              pro.accessUntil
                ? `${pro.subscriptionStatus === 'CANCELLED' ? 'Cancelada, ativo' : 'Ativo'} até ${dayMonth(pro.accessUntil, -1)}`
                : `Plano ${pro.plan === 'PLUS' ? 'Plus' : 'Padrão'}`
            }
            onPress={() => router.push('/pro/subscription')}
          />
        ) : pro ? (
          <AccountRow
            icon={Briefcase}
            label="Assinatura inativa"
            detail="Assine para voltar a receber pedidos"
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
        {/* What I reported from that same menu: "Em análise" (more can be added) or "Analisada". */}
        <AccountRow icon={Flag} label="Minhas denúncias" tint={colors.category.lilac} onPress={() => router.push('/profile/reports')} />
      </ListCard>

      <SectionHeader title="Ajuda" />
      <ListCard>
        <AccountRow
          icon={Mail}
          label="Falar com o suporte"
          detail="Escreva um e-mail para a equipe do Lebre"
          onPress={() => void writeToSupport()}
        />
        <AccountRow
          icon={Star}
          label="Dar feedback"
          detail="Conte o que você acha do aplicativo"
          tint={colors.yellow}
          onPress={() => router.push('/profile/feedback')}
        />
      </ListCard>
      <ListCard>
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
        backgroundColor: colors.white,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Pencil size={15} color={colors.ink} strokeWidth={2.5} />
      <FittedText variant="label">Editar</FittedText>
    </Pressable>
  );
}
