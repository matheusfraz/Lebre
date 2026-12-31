import type { Store, StoreProduct, Subscription } from '@lebre/shared';
import { router } from 'expo-router';
import { CalendarClock, Check, type LucideIcon, RefreshCw, RotateCcw, Settings } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { AppText, Badge, Button, Sticker } from '@/components';
import { border, colors, radius, spacing } from '@/theme';
import { shortDate } from '../dates';
import { phoneStore } from '../store/phone-store';
import { useStore } from '../store/useStore';

const IOS = Platform.OS === 'ios';

const STORE_LABEL: Record<Store, { by: string; the: string }> = {
  APPLE: { by: 'pela App Store', the: 'A App Store' },
  GOOGLE: { by: 'pelo Google Play', the: 'O Google Play' },
};

const OPTIONS: { option: StoreProduct; icon: LucideIcon; title: string; per: string; text: string; badge?: string }[] = [
  {
    option: 'MONTHLY',
    icon: RefreshCw,
    title: 'Mensal',
    per: 'por mês',
    text: 'Renova sozinha todo mês. Você não precisa lembrar, e cancela quando quiser.',
    badge: 'Recomendada',
  },
  {
    option: 'THIRTY_DAYS',
    icon: CalendarClock,
    title: '30 dias',
    per: 'uma vez',
    text: 'Não renova sozinha. Quando acabar, você decide se compra de novo. Avisamos antes.',
  },
];

/**
 * The subscription bought in the App Store or Google Play, the same on Android and iPhone: monthly, renewed by the store,
 * or 30 days bought once. Shows what can be bought now, or what was bought and where to manage it. Nothing can be bought
 * during the free period: the store would charge right away. What can be bought comes from the API (`store.canBuy`).
 */
export function SubscriptionOptions({ subscription }: { subscription: Subscription }) {
  const { store, price } = subscription;
  const shop = useStore(store);
  const [picked, setPicked] = useState<StoreProduct>('MONTHLY');
  const { current } = store;
  const canBuy = store.canBuy.MONTHLY || store.canBuy.THIRTY_DAYS;
  const chosen: StoreProduct = store.canBuy[picked] ? picked : store.canBuy.MONTHLY ? 'MONTHLY' : 'THIRTY_DAYS';
  const amountOf = (product: StoreProduct) => shop.prices?.[store.products[product]] ?? `R$ ${price ?? '–'}`;
  // Bought in the other phone's store: only managed there.
  const elsewhere = !!current && Platform.OS !== 'web' && (current.store === 'APPLE') !== IOS;
  const buying = canBuy && shop.ready;
  const busy = shop.phase !== 'idle';
  // Nothing to sell yet: the free period, or too many days still paid.
  const opensAt = canBuy
    ? null
    : (store.buyAgainAt ?? (new Date(subscription.trialEndsAt).getTime() > Date.now() ? subscription.trialEndsAt : null));

  return (
    <View style={{ gap: spacing.lg }}>
      {store.pending ? (
        <Sticker color={colors.yellow} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
          <AppText variant="h3">Esperando seu pagamento</AppText>
          <AppText>
            Pague o Pix com o código que o Google Play mostrou. Ele também fica no Google Play, em Pagamentos e assinaturas. Assim que o
            pagamento cair, sua assinatura começa sozinha.
          </AppText>
        </Sticker>
      ) : current?.renews ? (
        <AppText color={colors.muted}>
          {subscription.status === 'OVERDUE'
            ? `${STORE_LABEL[current.store].the} não conseguiu cobrar a renovação. Confira sua forma de pagamento para continuar recebendo pedidos.`
            : `Sua assinatura é ${STORE_LABEL[current.store].by} e renova sozinha todo mês.`}
        </AppText>
      ) : (
        <>
          <AppText color={colors.muted}>
            {canBuy
              ? current
                ? 'Seus dias estão acabando. Se comprar mais 30 agora, eles só começam a contar quando estes acabarem.'
                : 'Escolha uma opção para receber pedidos.'
              : current && opensAt
                ? `Para continuar depois, escolha uma destas opções a partir de ${shortDate(opensAt)}. Avisamos antes de acabar.`
                : opensAt
                  ? `Se quiser continuar depois, escolha uma destas opções a partir de ${shortDate(opensAt)}. Até lá, você não precisa fazer nada.`
                  : 'Estas são as opções de assinatura.'}
          </AppText>
          <View style={{ gap: spacing.lg }} accessibilityRole={buying ? 'radiogroup' : undefined}>
            {OPTIONS.filter((o) => !canBuy || store.canBuy[o.option]).map((o) => (
              <OptionCard
                key={o.option}
                {...o}
                amount={amountOf(o.option)}
                selected={buying ? chosen === o.option : null}
                onPress={() => setPicked(o.option)}
              />
            ))}
          </View>
          {buying && (
            <View style={{ gap: spacing.md }}>
              <Button
                label={chosen === 'MONTHLY' ? `Assinar por ${amountOf('MONTHLY')}/mês` : `Comprar 30 dias por ${amountOf('THIRTY_DAYS')}`}
                icon={Check}
                onPress={() => void shop.buy(chosen)}
                loading={busy}
                disabled={busy || !shop.prices?.[store.products[chosen]]}
              />
              <AppText variant="small" color={colors.muted} center>
                {chosen === 'MONTHLY'
                  ? `O pagamento é feito ${STORE_LABEL[IOS ? 'APPLE' : 'GOOGLE'].by} e renova todo mês pelo mesmo valor até você cancelar na loja, pelo menos 24 horas antes da renovação.`
                  : `O pagamento é feito uma vez ${STORE_LABEL[IOS ? 'APPLE' : 'GOOGLE'].by}.`}{' '}
                O Lebre não vê os dados do seu cartão.
              </AppText>
            </View>
          )}
          {canBuy && !shop.ready && (
            <AppText color={colors.muted}>
              {phoneStore.available
                ? 'A compra ainda não está disponível. Fale com o suporte do Lebre para continuar recebendo pedidos.'
                : `A compra só funciona no app instalado ${IOS ? 'pela App Store' : 'pelo Google Play'}, na versão mais nova.`}
            </AppText>
          )}
          {buying && shop.prices && !shop.prices[store.products[chosen]] && !shop.message && (
            <AppText color={colors.muted}>
              Esta opção não está disponível agora {IOS ? 'na App Store' : 'no Google Play'}. Tente de novo mais tarde.
            </AppText>
          )}
        </>
      )}

      {shop.message && (
        <AppText color={shop.message.error ? colors.danger : colors.ink} accessibilityLiveRegion="polite">
          {shop.message.text}
        </AppText>
      )}
      {current?.test && <Badge label="Compra de teste" color={colors.category.white} />}
      {current?.product === 'MONTHLY' &&
        (elsewhere ? (
          <AppText color={colors.muted}>
            {current.store === 'APPLE'
              ? 'Para cancelar, use o iPhone em que você assinou: Ajustes, seu nome, Assinaturas.'
              : 'Para cancelar, use o Android em que você assinou: Google Play, Pagamentos e assinaturas.'}
          </AppText>
        ) : (
          shop.ready && <Button label="Gerenciar ou cancelar" icon={Settings} variant="outline" onPress={shop.manage} />
        ))}
      {shop.ready && !store.pending && !current?.renews && (canBuy || !!current) && (
        <Button label="Restaurar compras" icon={RotateCcw} variant="ghost" compact onPress={() => void shop.restore()} disabled={busy} />
      )}
      {buying && !shop.prices && shop.message?.error && <Button label="Tentar de novo" variant="outline" compact onPress={shop.retry} />}
      {canBuy && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.lg }}>
          <LegalLink label="Termos de Uso" href="/legal/terms" />
          <LegalLink label="Política de Privacidade" href="/legal/privacy" />
        </View>
      )}
    </View>
  );
}

function LegalLink({ label, href }: { label: string; href: '/legal/terms' | '/legal/privacy' }) {
  return (
    <AppText
      variant="small"
      color={colors.purple}
      accessibilityRole="link"
      onPress={() => router.push(href)}
      style={{ paddingVertical: spacing.sm }}
    >
      {label}
    </AppText>
  );
}

interface CardProps {
  icon: LucideIcon;
  title: string;
  amount: string;
  per: string;
  text: string;
  badge?: string;
  /** Null: only to read, not to choose. */
  selected: boolean | null;
  onPress: () => void;
}

function OptionCard({ icon: Icon, title, amount, per, text, badge, selected, onPress }: CardProps) {
  const readOnly = selected === null;
  return (
    <Pressable
      onPress={onPress}
      disabled={readOnly}
      accessibilityRole={readOnly ? undefined : 'radio'}
      accessibilityState={readOnly ? undefined : { selected }}
      accessibilityLabel={`${title}, ${amount} ${per}. ${text}`}
    >
      <Sticker color={selected ? colors.yellow : colors.white} contentStyle={{ gap: spacing.sm, padding: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.sm,
              borderWidth: border.width,
              borderColor: colors.ink,
              backgroundColor: selected ? colors.white : colors.purpleSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon size={22} color={colors.ink} strokeWidth={2.5} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
              <AppText variant="h3">{title}</AppText>
              {badge && <Badge label={badge} color={selected ? colors.white : colors.yellow} />}
            </View>
            <AppText>
              <AppText style={{ fontWeight: '800' }}>{amount}</AppText> {per}
            </AppText>
          </View>
        </View>
        <AppText variant="small">{text}</AppText>
      </Sticker>
    </Pressable>
  );
}
