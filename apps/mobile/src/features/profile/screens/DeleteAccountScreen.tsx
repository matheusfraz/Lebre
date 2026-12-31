import { router } from 'expo-router';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  CreditCard,
  Heart,
  MapPin,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Button, IconButton, Sticker, TabPage, TextField } from '@/components';
import { useSession } from '@/features/auth/session';
import { revokeGoogle } from '@/features/auth/social';
import { ApiError } from '@/lib/api';
import { colors, spacing } from '@/theme';
import { useDeleteAccount, useSubscription } from '../api';

/** The word typed to confirm, so the account is never deleted by a stray tap. */
const CONFIRM_WORD = 'EXCLUIR';

/** One of the things that are erased, two to a line. */
function Erased({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <View style={{ width: '46%', flexGrow: 1, alignItems: 'center', gap: spacing.sm }}>
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          backgroundColor: colors.category.coral,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={24} color={colors.ink} strokeWidth={2.4} />
      </View>
      <AppText variant="small" center style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </View>
  );
}

/** The whole list, for who wants to read it: closed until it is tapped. */
function Details({ pro, byApple }: { pro: boolean; byApple: boolean }) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <Sticker shadow={false}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.lg,
          backgroundColor: pressed ? colors.lavender : 'transparent',
        })}
      >
        <AppText variant="h3" style={{ flex: 1 }}>
          O que some e o que fica
        </AppText>
        <Chevron size={20} color={colors.ink} strokeWidth={2.5} />
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.lg }}>
          <Detail title="Some para sempre">
            {`Nome, e-mail, celular, foto, endereços, fotos dos pedidos, favoritos e notificações.${
              pro ? ' Também o CPF, as fotos do documento, a selfie e o perfil de profissional.' : ''
            } Pedidos em aberto são cancelados${pro ? ' e seus orçamentos são retirados' : ''}.${
              pro && !byApple ? ' A assinatura é cancelada e nada mais é cobrado.' : ''
            }`}
          </Detail>
          <Detail title="Fica, sem o seu nome">
            Conversas, avaliações e serviços já feitos, para quem trabalhou com você. Recibos de pagamento e o aceite dos termos ficam
            guardados porque a lei exige.
          </Detail>
          <Detail title="Se quiser voltar">
            Você pode criar outra conta com o mesmo e-mail, Google ou Apple, mas ela começa do zero. O Lebre também sai dos apps conectados
            ao seu Google ou Apple.
          </Detail>
        </View>
      )}
    </Sticker>
  );
}

function Detail({ title, children }: { title: string; children: string }) {
  return (
    <View style={{ gap: 2 }}>
      <AppText variant="label">{title}</AppText>
      <AppText color={colors.muted}>{children}</AppText>
    </View>
  );
}

/**
 * Perfil > Conta > Excluir conta. Shows what is erased in four pictures, with the whole list (and what stays, without the
 * name, for the people the user worked with) one tap away, then asks for the word EXCLUIR. The API refuses while a service is booked.
 */
export function DeleteAccountScreen() {
  const { me, signOut } = useSession();
  const deleteAccount = useDeleteAccount();
  const [word, setWord] = useState('');
  const [error, setError] = useState<string>();
  const confirmed = word.trim().toUpperCase() === CONFIRM_WORD;
  const pro = !!me?.professional;
  // Only the person can cancel what Apple renews. What Google Play renews, the API cancels.
  const bought = useSubscription(pro).data?.store.current;
  const byApple = bought?.store === 'APPLE' && bought.renews;

  async function submit() {
    setError(undefined);
    try {
      await deleteAccount.mutateAsync();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'account_suspended') return setError(e.message);
      if (e instanceof ApiError && e.status === 409) {
        return setError('Você tem um serviço agendado ou em andamento. Conclua ou cancele o serviço antes de excluir a conta.');
      }
      return setError('Não foi possível excluir a conta agora. Nada foi apagado. Tente de novo em instantes.');
    }
    // The API already revoked a Sign in with Apple; Google's is revoked here, where the Google session is.
    await revokeGoogle();
    await signOut();
    router.replace('/welcome');
    Alert.alert('Conta excluída', 'Seus dados foram apagados. Obrigado por ter usado o Lebre.');
  }

  return (
    <TabPage
      page="leaving"
      top={
        <View style={{ alignSelf: 'flex-start' }}>
          <IconButton icon={ArrowLeft} label="Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
      }
      title={'Excluir\nconta'}
      overlap={36}
      tabBar={false}
    >
      <Sticker contentStyle={{ padding: spacing.lg, paddingVertical: spacing.xl, gap: spacing.xl }}>
        <AppText variant="h2" center>
          Tudo isso some para sempre
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.lg }}>
          <Erased icon={UserRound} label={pro ? 'Seu perfil e documentos' : 'Seu perfil'} />
          <Erased icon={MapPin} label="Endereços e fotos" />
          <Erased icon={ClipboardList} label={pro ? 'Pedidos e orçamentos em aberto' : 'Pedidos em aberto'} />
          {pro && !byApple ? <Erased icon={CreditCard} label="Sua assinatura" /> : <Erased icon={Heart} label="Seus favoritos" />}
        </View>
      </Sticker>

      {byApple && (
        <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">Cancele antes sua assinatura na App Store</AppText>
          <AppText>
            Só você pode cancelar: no iPhone, abra Ajustes, toque no seu nome e em Assinaturas. Se não cancelar, a Apple continua cobrando
            mesmo com a conta excluída.
          </AppText>
        </Sticker>
      )}

      <Details pro={pro} byApple={!!byApple} />

      <TextField
        label={`Digite ${CONFIRM_WORD} para confirmar`}
        value={word}
        onChangeText={setWord}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder={CONFIRM_WORD}
        error={error}
      />

      <Button
        label="Excluir minha conta"
        variant="destructive"
        icon={Trash2}
        onPress={submit}
        disabled={!confirmed}
        loading={deleteAccount.isPending}
      />
      <Button label="Voltar sem excluir" variant="ghost" onPress={() => router.back()} disabled={deleteAccount.isPending} />
    </TabPage>
  );
}
