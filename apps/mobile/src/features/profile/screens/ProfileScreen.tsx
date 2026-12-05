import { router } from 'expo-router';
import { Briefcase, ChevronRight, CreditCard, LogOut, MapPin, Repeat, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, Badge, Screen, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { env } from '@/lib/env';
import { colors, radius, spacing } from '@/theme';
import { useAddresses } from '../api';

function Row({ icon: Icon, label, detail, onPress, color = colors.white }: { icon: LucideIcon; label: string; detail?: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <Sticker color={color} contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
        <View style={{ width: 40, height: 40, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' }}>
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
      </Sticker>
    </Pressable>
  );
}

export function ProfileScreen() {
  const { me, mode, setMode, signOut } = useSession();
  const addresses = useAddresses();
  const pro = me?.professional;

  return (
    <Screen>
      <AppText variant="h1">Perfil</AppText>
      <Sticker color={colors.purple} contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.lg, alignItems: 'center' }}>
        <Avatar name={me?.name} photoUrl={me?.photoUrl} size={72} round />
        <View style={{ flex: 1, gap: 6 }}>
          <AppText variant="h2" color={colors.white}>
            {me?.name ?? 'Sem nome'}
          </AppText>
          <AppText color={colors.purpleSoft}>{me?.phone}</AppText>
          {pro && <Badge label={mode === 'professional' ? 'Modo profissional' : 'Modo cliente'} color={colors.yellow} />}
        </View>
      </Sticker>

      {pro ? (
        <Row
          icon={Repeat}
          label={mode === 'professional' ? 'Usar como cliente' : 'Usar como profissional'}
          detail={mode === 'professional' ? 'Pedir serviços para você' : 'Ver pedidos da sua região'}
          color={colors.yellowSoft}
          onPress={() => {
            setMode(mode === 'professional' ? 'client' : 'professional');
            router.navigate('/home');
          }}
        />
      ) : (
        <Row icon={Briefcase} label="Quero trabalhar no Lebre" detail="4 meses grátis para profissionais" color={colors.yellowSoft} onPress={() => router.push('/pro/become')} />
      )}

      <Row icon={MapPin} label="Endereços" detail={addresses.data?.map((a) => a.label).join(', ') || 'Nenhum cadastrado'} onPress={() => router.push('/addresses/new')} />
      {pro && <Row icon={CreditCard} label="Assinatura" detail={`Plano ${pro.plan === 'PLUS' ? 'Plus' : 'Padrão'}`} onPress={() => router.push('/pro/subscription')} />}
      <Row
        icon={LogOut}
        label="Sair"
        onPress={async () => {
          await signOut();
          router.replace('/welcome');
        }}
      />
      {env.demo && (
        <AppText variant="small" color={colors.muted} center>
          Modo demonstração: dados de exemplo, nada é salvo.
        </AppText>
      )}
    </Screen>
  );
}
