import type { LegalDocument } from '@lebre/shared';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, ChevronRight, EyeOff, FileText, Hand, Handshake, ShieldCheck, Trash2, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Badge, Button, Screen, Sticker } from '@/components';
import { meQueryOptions, useSession } from '@/features/auth/session';
import { queryClient } from '@/lib/query';
import { colors, radius, spacing } from '@/theme';
import { useAcceptLegal } from '../api';
import { TermsCheckbox } from '../components/TermsCheckbox';

const DOCUMENTS: { document: LegalDocument; title: string; summary: string; icon: LucideIcon; color: string }[] = [
  {
    document: 'terms',
    title: 'Termos de Uso',
    summary: 'Como funcionam pedidos, orçamentos, avaliações e a assinatura.',
    icon: FileText,
    color: colors.yellow,
  },
  {
    document: 'privacy',
    title: 'Política de Privacidade',
    summary: 'Quais dados usamos, quem vê cada um e os seus direitos.',
    icon: ShieldCheck,
    color: colors.category.mint,
  },
];

const HIGHLIGHTS: { icon: LucideIcon; text: string }[] = [
  { icon: Handshake, text: 'Preço, pagamento e serviço são combinados direto entre você e o profissional.' },
  { icon: EyeOff, text: 'Sua rua e seu número nunca aparecem no seu perfil.' },
  { icon: Trash2, text: 'Você pode excluir sua conta e seus dados quando quiser.' },
];

function IconTile({ icon: Icon, color, size = 44 }: { icon: LucideIcon; color: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.sm,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={size * 0.48} color={colors.ink} strokeWidth={2.5} />
    </View>
  );
}

/** One document: what it covers in a line, "Atualizado" when it is the one that changed, and a tap opens the full text. */
function DocumentCard({ item, updated }: { item: (typeof DOCUMENTS)[number]; updated: boolean }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Ler ${item.title}`}
      onPress={() => router.push(`/legal/${item.document}`)}
      style={({ pressed }) => ({ transform: [{ translateX: pressed ? 2 : 0 }, { translateY: pressed ? 2 : 0 }] })}
    >
      <Sticker contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        <IconTile icon={item.icon} color={item.color} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          {updated && <Badge label="Atualizado" color={colors.category.lilac} uppercase />}
          <AppText variant="h3">{item.title}</AppText>
          <AppText variant="small" color={colors.muted}>
            {item.summary}
          </AppText>
          <AppText variant="small" color={colors.purple} style={{ fontWeight: '800' }}>
            Ler o texto completo
          </AppText>
        </View>
        <ChevronRight size={22} color={colors.ink} strokeWidth={2.75} />
      </Sticker>
    </Pressable>
  );
}

/**
 * Shown before anything else when the terms or the privacy policy have a version this account has not
 * accepted (`me.pendingConsents`). For a new account it is the sign-up step right after the e-mail code,
 * before name and phone (it has no name yet: "Antes de começar"); for an existing one, after a new version.
 * The mascot and a headline on top, one card per document (each opens its full text), the main points,
 * and at the end of the scroll the acceptance box with "Aceitar e continuar".
 */
export function UpdatedTermsScreen() {
  const { me, signOut } = useSession();
  const { pro } = useLocalSearchParams<{ pro?: string }>();
  const accept = useAcceptLegal();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string>();
  const pending = me?.pendingConsents ?? [];
  const name = me?.name?.split(' ')[0];
  // No name and no address yet: the account is being created now.
  const signingUp = !me?.onboarded;

  async function submit() {
    setError(undefined);
    try {
      await accept.mutateAsync(pending);
      await queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 });
      // Back to the start, which goes on to name and phone for a new account. `pro` keeps "Quero trabalhar no Lebre".
      router.replace({ pathname: '/', params: pro ? { pro } : {} });
    } catch {
      setError('Não conseguimos salvar o aceite. Confira a internet e tente de novo.');
    }
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm }}>
        <Sticker
          color={colors.purple}
          rounded={radius.xl}
          contentStyle={{ paddingVertical: spacing.md, paddingHorizontal: spacing.xl, alignItems: 'center' }}
        >
          <Image source={require('../../../../assets/images/mascot.png')} style={{ width: 150, height: 112 }} contentFit="contain" />
        </Sticker>
        <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
          {signingUp ? <Badge label="Bem-vindo ao Lebre" icon={Hand} uppercase /> : <Badge label="Novidade" icon={FileText} uppercase />}
        </View>
        <AppText variant="h1" center>
          {signingUp ? 'Antes de começar' : name ? `${name}, atualizamos nossas regras` : 'Atualizamos nossas regras'}
        </AppText>
        <AppText color={colors.muted} center style={{ alignSelf: 'center', maxWidth: 330 }}>
          {signingUp
            ? 'Veja como o Lebre funciona e como cuidamos dos seus dados. Depois é só aceitar para criar sua conta.'
            : 'Para seguir usando o Lebre, dê uma olhada no que mudou e aceite a versão nova.'}
        </AppText>
      </View>

      <View style={{ gap: spacing.md }}>
        {DOCUMENTS.map((item) => (
          // "Atualizado" only tells something when just one of the two changed.
          <DocumentCard key={item.document} item={item} updated={!signingUp && pending.length === 1 && pending.includes(item.document)} />
        ))}
      </View>

      <Sticker color={colors.yellowSoft} shadow={false} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <AppText variant="caption">EM RESUMO</AppText>
        {HIGHLIGHTS.map(({ icon, text }) => (
          <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <IconTile icon={icon} color={colors.white} size={36} />
            <AppText variant="small" style={{ flex: 1, fontWeight: '600' }}>
              {text}
            </AppText>
          </View>
        ))}
      </Sticker>

      <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
        <TermsCheckbox checked={checked} onChange={setChecked} />
        {error && (
          <AppText variant="small" color={colors.danger}>
            {error}
          </AppText>
        )}
        <Button
          label="Aceitar e continuar"
          icon={ArrowRight}
          onPress={submit}
          disabled={!checked || pending.length === 0}
          loading={accept.isPending}
        />
        <Button
          label={signingUp ? 'Usar outro e-mail' : 'Sair da conta'}
          variant="ghost"
          compact
          onPress={signOut}
          disabled={accept.isPending}
        />
      </View>
    </Screen>
  );
}
