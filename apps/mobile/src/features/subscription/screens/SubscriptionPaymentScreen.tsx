import type { BillingMethod, Subscription } from '@lebre/shared';
import { Image } from 'expo-image';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, Check, CreditCard, Lock, QrCode } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Badge, Button, ErrorState, Header, Loading, Screen, Sticker, TextField } from '@/components';
import { useSession } from '@/features/auth/session';
import { colors, radius, spacing } from '@/theme';
import { activationErrorMessage, pixErrorMessage, useActivateSubscription, useChoosePix, useSubscription } from '../api';
import { paymentsOffered } from '../availability';
import {
  BRAND_LABEL,
  cardBrand,
  expiresBefore,
  formatCardNumber,
  formatCpf,
  formatExpiry,
  isValidCardNumber,
  isValidCpf,
  parseExpiry,
} from '../card';
import { ChargeTimeline } from '../components/ChargeTimeline';
import { FreePeriodHero } from '../components/FreePeriodHero';
import { SubscriptionOptions } from '../components/SubscriptionOptions';
import { MethodPicker } from '../components/MethodPicker';
import { lastFreeDay, shortDate } from '../dates';

/**
 * How the professional pays the subscription: the card form, or Pix. Comes from the profile of a new
 * professional once the free period is over (`?from=signup`, which goes on to the identity verification), the verification once approved, the
 * profile notice near the end of the free period and Perfil > Assinatura. `?change=1` changes between card and Pix, and
 * `?change=card` puts another card in place of the one registered.
 *
 * While the API offers neither (`methods`, off since the subscription goes through the stores), only the free period.
 * The card is never saved on the phone: it lives in this screen's state and goes once to the API.
 */
export function SubscriptionPaymentScreen() {
  const { from, change } = useLocalSearchParams<{ from?: string; change?: string }>();
  const afterSignup = from === 'signup';
  const sub = useSubscription(true);
  const newCard = change === 'card';
  const [cardReplaced, setCardReplaced] = useState(false);
  // The way to pay being replaced: the form stays until another one is in its place.
  const [replaced, setReplaced] = useState<BillingMethod | null>();
  if (sub.data && replaced === undefined) setReplaced(change ? sub.data.billingMethod : null);

  if (sub.isLoading)
    return (
      <Screen>
        <Header back={!afterSignup} />
        <Loading />
      </Screen>
    );
  if (sub.error || !sub.data)
    return (
      <Screen>
        <Header back={!afterSignup} />
        <ErrorState error={sub.error} onRetry={() => sub.refetch()} />
      </Screen>
    );

  const s = sub.data;
  if (newCard && !cardReplaced && s.billingMethod === 'CARD' && paymentsOffered) {
    return <PaymentForm subscription={s} methods={['CARD']} afterSignup={false} onReplaced={() => setCardReplaced(true)} />;
  }
  if (s.billingMethod && (cardReplaced || s.billingMethod !== replaced)) {
    // No free or paid time left: straight to the code, since nothing works before it is paid.
    if (s.pix?.open && paymentsOffered) return <Redirect href="/pro/pix" />;
    return <Done subscription={s} afterSignup={afterSignup} />;
  }
  const methods = s.methods.filter((method) => method !== replaced);
  if (!paymentsOffered || methods.length === 0) return <FreePeriodOnly subscription={s} afterSignup={afterSignup} />;
  return <PaymentForm subscription={s} methods={methods} afterSignup={afterSignup} />;
}

function PaymentForm({
  methods,
  onReplaced,
  ...props
}: {
  subscription: Subscription;
  methods: BillingMethod[];
  afterSignup: boolean;
  /** Set when the card takes the place of another. */
  onReplaced?: () => void;
}) {
  const [method, setMethod] = useState(methods[0]);
  const picker = methods.length > 1 ? <MethodPicker value={method} onChange={setMethod} /> : null;
  return method === 'PIX' ? <PixForm {...props} picker={picker} /> : <CardForm {...props} picker={picker} onReplaced={onReplaced} />;
}

interface FormProps {
  subscription: Subscription;
  afterSignup: boolean;
  /** Card or Pix, on top of either form. */
  picker: ReactNode;
}

/** Choosing Pix: only the CPF, when the profile has none, and how it works. */
function PixForm({ subscription, afterSignup, picker }: FormProps) {
  const choose = useChoosePix();
  const [cpf, setCpf] = useState('');
  const sending = useRef(false);
  // When the first Pix is due: the end of the free period, or of the month already paid. Neither: now.
  const firstDue = firstDueOf(subscription);
  const free = subscription.status === 'TRIAL' && !!firstDue;
  const complete = subscription.cpfOnFile || isValidCpf(cpf);

  async function submit() {
    if (!complete || sending.current) return;
    sending.current = true;
    try {
      await choose.mutateAsync({ cpf: subscription.cpfOnFile ? undefined : cpf.replace(/\D/g, '') });
    } catch {
      // Shown below, from the mutation.
    } finally {
      sending.current = false;
    }
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.md }}>
          {choose.error && (
            <AppText color={colors.danger} accessibilityLiveRegion="polite">
              {pixErrorMessage(choose.error)}
            </AppText>
          )}
          <Button
            label={firstDue ? 'Escolher Pix' : 'Gerar meu Pix'}
            icon={QrCode}
            onPress={submit}
            loading={choose.isPending}
            disabled={!complete}
          />
          {afterSignup ? (
            <Button
              label={free ? 'Continuar grátis por enquanto' : 'Escolher depois'}
              variant="ghost"
              compact
              onPress={() => leave(true)}
              disabled={choose.isPending}
            />
          ) : (
            <AppText variant="small" color={colors.muted} center>
              Cancele quando quiser, sem multa.
            </AppText>
          )}
        </View>
      }
    >
      <Header title="Sua assinatura" back={!afterSignup} />
      <FreePeriodHero trialEndsAt={subscription.trialEndsAt} price={subscription.price} free={free} nextCharge={firstDue} />
      {picker}
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        {firstDue && <Line label="Primeiro Pix vence em" value={shortDate(firstDue)} />}
        <Line label="Valor" value={`R$ ${subscription.price ?? '–'},00/mês`} />
        <AppText color={colors.muted}>
          {firstDue
            ? 'Nada é cobrado agora. O código aparece no app 5 dias antes de cada vencimento, e avisamos você.'
            : 'Você recebe pedidos assim que o Pix for confirmado. Nos próximos meses, o código aparece 5 dias antes do vencimento.'}
        </AppText>
      </Sticker>
      {!subscription.cpfOnFile && (
        <TextField
          label="Seu CPF"
          value={cpf}
          onChangeText={(t) => setCpf(formatCpf(t))}
          placeholder="000.000.000-00"
          keyboardType="number-pad"
          maxLength={14}
          hint="É o mesmo da verificação do seu perfil."
          error={cpf.length === 14 && !isValidCpf(cpf) ? 'Confira o CPF.' : undefined}
        />
      )}
    </Screen>
  );
}

/** For who registers the card before being verified. */
const HOLD_NOTE = 'Seu cartão só é cobrado depois que sua identidade for aprovada. Avisamos você do dia da primeira cobrança.';

/** When a way to pay chosen now is first charged: the end of the free or paid time, or null for right away. */
function firstDueOf(s: Subscription): string | null {
  const end =
    s.status === 'TRIAL' ? s.trialEndsAt : s.status === 'CANCELLED' ? s.accessUntil : s.status === 'ACTIVE' ? s.nextChargeAt : null;
  return end && new Date(end).getTime() > Date.now() ? end : null;
}

/** Where to go once this screen is done: the identity verification after the sign-up, back to the subscription otherwise. */
function leave(afterSignup: boolean) {
  if (afterSignup) router.replace('/pro/verification?from=signup');
  else if (!router.canGoBack()) router.replace('/work');
  else router.back();
}

function CardForm({ subscription, afterSignup, picker, onReplaced }: FormProps & { onReplaced?: () => void }) {
  const activate = useActivateSubscription();
  const { me } = useSession();
  // Not verified yet: the card is registered, and nothing is charged before the approval.
  const waits = !me?.professional?.verifiedAt;
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [ccv, setCcv] = useState('');
  const [holderName, setHolderName] = useState('');
  const [cpf, setCpf] = useState('');
  const [someoneElse, setSomeoneElse] = useState(false);
  const [holderCpf, setHolderCpf] = useState('');
  const [error, setError] = useState<string>();
  const [touched, setTouched] = useState(false);
  // A second tap while the first request is on its way is ignored here too (the API refuses it as well).
  const sending = useRef(false);

  const firstDue = firstDueOf(subscription);
  const free = subscription.status === 'TRIAL' && !!firstDue;
  const firstCharge = firstDue ? new Date(firstDue) : new Date();
  const digits = number.replace(/\D/g, '');
  const brand = cardBrand(digits);
  const parsedExpiry = parseExpiry(expiry);

  const problems = {
    number: digits.length >= 13 && !isValidCardNumber(digits) ? 'Confira o número do cartão.' : undefined,
    expiry: !parsedExpiry
      ? expiry.length === 5
        ? 'Validade inválida.'
        : undefined
      : expiresBefore(parsedExpiry, new Date())
        ? 'Este cartão está vencido.'
        : expiresBefore(parsedExpiry, firstCharge)
          ? `Este cartão vence antes da primeira cobrança (${shortDate(firstCharge.toISOString())}).`
          : undefined,
    cpf: !subscription.cpfOnFile && cpf.length === 14 && !isValidCpf(cpf) ? 'Confira o CPF.' : undefined,
    holderCpf: someoneElse && holderCpf.length === 14 && !isValidCpf(holderCpf) ? 'Confira o CPF do titular.' : undefined,
  };
  const complete =
    isValidCardNumber(digits) &&
    !!parsedExpiry &&
    !problems.expiry &&
    /^\d{3,4}$/.test(ccv) &&
    holderName.trim().length >= 2 &&
    (subscription.cpfOnFile || isValidCpf(cpf)) &&
    (!someoneElse || isValidCpf(holderCpf));

  const amount = `R$ ${subscription.price ?? '–'}`;
  const submitLabel = onReplaced
    ? firstDue || waits
      ? 'Trocar cartão'
      : `Trocar e pagar ${amount} agora`
    : firstDue || waits
      ? 'Cadastrar cartão'
      : `Assinar por ${amount}/mês`;

  async function submit() {
    setTouched(true);
    if (!complete || !parsedExpiry || sending.current) return;
    sending.current = true;
    setError(undefined);
    try {
      await activate.mutateAsync({
        number: digits,
        expiryMonth: parsedExpiry.month,
        expiryYear: parsedExpiry.year,
        ccv,
        holderName: holderName.trim(),
        cpf: subscription.cpfOnFile ? undefined : cpf.replace(/\D/g, ''),
        holderCpf: someoneElse ? holderCpf.replace(/\D/g, '') : undefined,
        replace: onReplaced ? true : undefined,
      });
      onReplaced?.();
      // The subscription query now has the card, so this screen shows the "Pronto" view.
    } catch (e) {
      setError(activationErrorMessage(e));
    } finally {
      sending.current = false;
    }
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.md }}>
          {error && (
            <AppText color={colors.danger} accessibilityLiveRegion="polite">
              {error}
            </AppText>
          )}
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
            <Lock size={16} color={colors.success} strokeWidth={2.75} style={{ marginTop: 2 }} />
            <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
              Pagamento seguro pelo Asaas. O Lebre não guarda o número do seu cartão.
            </AppText>
          </View>
          <Button label={submitLabel} icon={Check} onPress={submit} loading={activate.isPending} disabled={!complete} />
          {afterSignup ? (
            <Button
              label={free ? 'Continuar grátis por enquanto' : 'Cadastrar o cartão depois'}
              variant="ghost"
              compact
              onPress={() => leave(true)}
              disabled={activate.isPending}
            />
          ) : (
            <AppText variant="small" color={colors.muted} center>
              Cancele quando quiser, sem multa.
            </AppText>
          )}
        </View>
      }
    >
      <Header title={onReplaced ? 'Trocar cartão' : 'Sua assinatura'} back={!afterSignup || free} />
      <FreePeriodHero trialEndsAt={subscription.trialEndsAt} price={subscription.price} free={free} nextCharge={firstDue} />
      {picker}
      {free && <ChargeTimeline trialEndsAt={subscription.trialEndsAt} price={subscription.price} />}
      {waits && <AppText color={colors.muted}>{HOLD_NOTE}</AppText>}

      <TextField
        label="Número do cartão"
        icon={CreditCard}
        value={number}
        onChangeText={(t) => setNumber(formatCardNumber(t))}
        placeholder="0000 0000 0000 0000"
        keyboardType="number-pad"
        autoComplete="cc-number"
        textContentType="creditCardNumber"
        maxLength={23}
        hint={brand ? `Cartão ${BRAND_LABEL[brand]}` : undefined}
        error={problems.number ?? (touched && !isValidCardNumber(digits) ? 'Digite o número do cartão.' : undefined)}
      />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <TextField
            label="Validade"
            value={expiry}
            onChangeText={(t) => setExpiry(formatExpiry(t))}
            placeholder="MM/AA"
            keyboardType="number-pad"
            autoComplete="cc-exp"
            maxLength={5}
            error={problems.expiry ?? (touched && !parsedExpiry ? 'Digite a validade.' : undefined)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <TextField
            label="CVV"
            value={ccv}
            onChangeText={(t) => setCcv(t.replace(/\D/g, '').slice(0, 4))}
            placeholder="123"
            keyboardType="number-pad"
            autoComplete="cc-csc"
            secureTextEntry
            maxLength={4}
            error={touched && !/^\d{3,4}$/.test(ccv) ? 'Código atrás do cartão.' : undefined}
          />
        </View>
      </View>
      <TextField
        label="Nome impresso no cartão"
        value={holderName}
        onChangeText={(t) => setHolderName(t.toUpperCase())}
        placeholder="Como está no cartão"
        autoCapitalize="characters"
        autoComplete="cc-name"
        autoCorrect={false}
        maxLength={100}
        error={touched && holderName.trim().length < 2 ? 'Digite o nome como está no cartão.' : undefined}
      />
      {!subscription.cpfOnFile && (
        <TextField
          label="Seu CPF"
          value={cpf}
          onChangeText={(t) => setCpf(formatCpf(t))}
          placeholder="000.000.000-00"
          keyboardType="number-pad"
          maxLength={14}
          hint="É o mesmo da verificação do seu perfil."
          error={problems.cpf ?? (touched && !isValidCpf(cpf) ? 'Digite o seu CPF.' : undefined)}
        />
      )}
      <Checkbox checked={someoneElse} onChange={setSomeoneElse} label="O cartão está no nome de outra pessoa" />
      {someoneElse && (
        <TextField
          label="CPF do titular do cartão"
          value={holderCpf}
          onChangeText={(t) => setHolderCpf(formatCpf(t))}
          placeholder="000.000.000-00"
          keyboardType="number-pad"
          maxLength={14}
          error={problems.holderCpf ?? (touched && !isValidCpf(holderCpf) ? 'Digite o CPF do titular.' : undefined)}
        />
      )}
    </Screen>
  );
}

/** Neither card nor Pix in the app: the free period and when it ends or, once it is over, the options of the store. */
function FreePeriodOnly({ subscription, afterSignup }: { subscription: Subscription; afterSignup: boolean }) {
  const free = new Date(subscription.trialEndsAt).getTime() > Date.now();
  const bought = subscription.status === 'PREPAID';
  if (!free)
    return (
      <Screen
        footer={
          bought ? (
            <Button label="Continuar" icon={ArrowRight} onPress={() => leave(afterSignup)} />
          ) : (
            <Button label={afterSignup ? 'Escolher depois' : 'Voltar'} variant="ghost" onPress={() => leave(afterSignup)} />
          )
        }
      >
        <Header title="Sua assinatura" back={!afterSignup} />
        <FreePeriodHero trialEndsAt={subscription.trialEndsAt} price={subscription.price} free={false} />
        {bought && (
          <Sticker color={colors.category.mint} contentStyle={{ padding: spacing.lg, gap: 4 }}>
            <AppText variant="h3">Tudo certo, sua assinatura está ativa</AppText>
            <AppText>Obrigado! Você já pode receber pedidos novos.</AppText>
          </Sticker>
        )}
        <SubscriptionOptions subscription={subscription} />
      </Screen>
    );
  return (
    <Screen footer={<Button label="Continuar" icon={ArrowRight} onPress={() => leave(afterSignup)} />}>
      <Header title="Sua assinatura" back={!afterSignup} />
      <FreePeriodHero trialEndsAt={subscription.trialEndsAt} price={subscription.price} free />
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.sm }}>
        <AppText variant="h3">Você não precisa pagar nada agora</AppText>
        <AppText color={colors.muted}>
          Use o Lebre de graça até {lastFreeDay(subscription.trialEndsAt)}. Nada é cobrado sozinho: quando acabar, você decide se quer
          assinar. Avisamos antes.
        </AppText>
      </Sticker>
    </Screen>
  );
}

/** The card is registered: summary of what happens next. */
function Done({ subscription, afterSignup }: { subscription: Subscription; afterSignup: boolean }) {
  const { me } = useSession();
  const name = me?.name?.split(' ')[0];
  const free = new Date(subscription.trialEndsAt).getTime() > Date.now();
  const { card, pix } = subscription;
  const brand = card?.brand ? card.brand.charAt(0) + card.brand.slice(1).toLowerCase() : 'Cartão';

  return (
    <Screen
      footer={
        <Button
          label={afterSignup ? 'Verificar minha identidade' : 'Voltar'}
          variant="secondary"
          icon={ArrowRight}
          onPress={() => leave(afterSignup)}
        />
      }
    >
      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg }}>
        <Sticker color={colors.yellow} rounded={radius.xl} contentStyle={{ padding: spacing.md, alignItems: 'center', width: 200 }}>
          <Image source={require('../../../../assets/images/hare-hello.png')} style={{ width: 150, height: 150 }} contentFit="contain" />
        </Sticker>
        <AppText variant="h1" center>
          {name ? `Pronto, ${name}!` : 'Pronto!'}
        </AppText>
        <AppText color={colors.muted} center style={{ alignSelf: 'center', maxWidth: 320 }}>
          {pix ? 'Sua assinatura será paga por Pix.' : 'Seu cartão está cadastrado.'}
          {afterSignup ? ' Falta verificar sua identidade para aparecer para os clientes.' : ''}
        </AppText>
      </View>
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="h3" style={{ fontWeight: '900' }}>
            Plano {subscription.plan === 'PLUS' ? 'Plus' : 'Padrão'}
          </AppText>
          <Badge
            label={free ? 'Período grátis' : subscription.chargeOnHold ? 'Aguardando aprovação' : 'Ativa'}
            color={colors.category.mint}
          />
        </View>
        {free && <Line label="Grátis até" value={shortDate(subscription.trialEndsAt, -1)} />}
        {subscription.nextChargeAt && (
          <Line
            label={pix ? 'Próximo Pix' : free ? 'Primeira cobrança' : 'Próxima cobrança'}
            value={shortDate(subscription.nextChargeAt)}
          />
        )}
        {subscription.chargeOnHold && <Line label="Primeira cobrança" value="Após a aprovação" />}
        {subscription.price && <Line label="Valor" value={`R$ ${subscription.price},00/mês`} />}
        {pix && <Line label="Código aparece em" value={shortDate(pix.opensAt)} />}
        {card?.last4 && <Line label="Cartão" value={`${brand} •••• ${card.last4}`} />}
      </Sticker>
      {subscription.chargeOnHold && (
        <AppText color={colors.muted} center>
          {HOLD_NOTE}
        </AppText>
      )}
      <AppText variant="small" color={colors.muted} center>
        Você pode cancelar quando quiser em Perfil › Assinatura.
      </AppText>
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <AppText color={colors.muted}>{label}</AppText>
      <AppText style={{ fontWeight: '800' }}>{value}</AppText>
    </View>
  );
}

function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      hitSlop={6}
      style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
    >
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: radius.sm - 3,
          borderWidth: 2,
          borderColor: colors.control,
          backgroundColor: checked ? colors.yellow : colors.white,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked && <Check size={18} color={colors.ink} strokeWidth={3} />}
      </View>
      <AppText style={{ flex: 1 }}>{label}</AppText>
    </Pressable>
  );
}
