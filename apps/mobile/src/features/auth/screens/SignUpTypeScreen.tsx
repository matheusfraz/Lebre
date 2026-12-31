import { FREE_UNTIL_LABEL } from '@lebre/shared';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, Briefcase, Check, Search, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Button, Header, Screen, Sticker } from '@/components';
import { signUpType, type SignUpType } from '@/lib/sign-up-type';
import { border, colors, radius, spacing } from '@/theme';
import { useSession } from '../session';

const TYPES: { type: SignUpType; icon: LucideIcon; title: string; text: string }[] = [
  { type: 'client', icon: Search, title: 'Sou cliente', text: 'Quero encontrar alguém para fazer um serviço.' },
  {
    type: 'professional',
    icon: Briefcase,
    title: 'Sou profissional',
    text: `Quero receber pedidos e oferecer meus serviços. Grátis até ${FREE_UNTIL_LABEL}.`,
  },
];

/**
 * "Cadastrar": client or professional, before the e-mail. Also shown after signing in to who tapped "Entrar no Lebre"
 * and has no finished sign-up (Google and Apple create the account on their own; or the app was closed halfway through).
 * Not final: a professional can also hire, and a client can start working later, from the profile.
 */
export function SignUpTypeScreen() {
  // Typed in "Entrar", when it had no account.
  const { email } = useLocalSearchParams<{ email?: string }>();
  const { status, me, signOut } = useSession();
  const [type, setType] = useState<SignUpType | null>(signUpType.get());
  const signedIn = status === 'signedIn';
  if (signedIn && me?.onboarded) return <Redirect href="/" />;

  function next() {
    if (!type) return;
    signUpType.set(type);
    // Signed in: the index route goes on to the terms and the other steps.
    if (signedIn) router.replace('/');
    else router.push({ pathname: '/sign-in', params: email ? { email } : {} });
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.md }}>
          <Button label="Continuar" icon={ArrowRight} onPress={next} disabled={!type} />
          {signedIn && <Button label="Entrar com outra conta" variant="ghost" onPress={signOut} />}
        </View>
      }
    >
      <Header back={!signedIn} />
      <AppText variant="h1">Como você quer usar o Lebre?</AppText>
      <AppText color={colors.muted}>
        {signedIn ? 'Seu cadastro ainda não está completo. Escolha uma opção para continuar.' : 'Escolha uma opção para criar sua conta.'}
      </AppText>
      <View style={{ gap: spacing.lg }} accessibilityRole="radiogroup">
        {TYPES.map((option) => (
          <TypeCard key={option.type} {...option} selected={type === option.type} onPress={() => setType(option.type)} />
        ))}
      </View>
      <AppText variant="small" color={colors.muted}>
        Dá para mudar depois: o profissional também pode pedir serviços, e o cliente pode começar a trabalhar pelo Perfil.
      </AppText>
    </Screen>
  );
}

interface TypeCardProps {
  icon: LucideIcon;
  title: string;
  text: string;
  selected: boolean;
  onPress: () => void;
}

function TypeCard({ icon: Icon, title, text, selected, onPress }: TypeCardProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${title}. ${text}`}>
      <Sticker
        color={selected ? colors.yellow : colors.white}
        contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}
      >
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: radius.sm,
            borderWidth: border.width,
            borderColor: colors.ink,
            backgroundColor: selected ? colors.white : colors.purpleSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={26} color={colors.ink} strokeWidth={2.5} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="h3">{title}</AppText>
          <AppText variant="small">{text}</AppText>
        </View>
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            borderWidth: border.width,
            borderColor: colors.ink,
            backgroundColor: selected ? colors.ink : colors.white,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected && <Check size={16} color={colors.yellow} strokeWidth={3.5} />}
        </View>
      </Sticker>
    </Pressable>
  );
}
