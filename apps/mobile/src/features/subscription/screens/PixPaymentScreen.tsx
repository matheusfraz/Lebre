import { formatBRL } from '@lebre/shared';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { ArrowRight, Check, Copy } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText, Badge, Button, ErrorState, Header, Loading, Screen, Sticker } from '@/components';
import { colors, radius, spacing } from '@/theme';
import { usePixCode } from '../api';
import { paymentsOffered } from '../availability';
import { shortDate } from '../dates';

/** The month's Pix: QR code, "copia e cola" and, as soon as Asaas confirms it, "Pix recebido". */
export function PixPaymentScreen() {
  // Not on the iPhone (App Store rules on payments outside Apple).
  if (!paymentsOffered) return <Redirect href="/pro/subscription" />;
  return <PixPayment />;
}

function PixPayment() {
  const pix = usePixCode();
  const [seenCode, setSeenCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const code = pix.data?.code;
  if (code && !seenCode) setSeenCode(true);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 3_000);
    return () => clearTimeout(timer);
  }, [copied]);

  if (pix.isLoading)
    return (
      <Screen>
        <Header title="Pagar com Pix" />
        <Loading />
      </Screen>
    );
  if (!pix.data)
    return (
      <Screen>
        <Header title="Pagar com Pix" />
        <ErrorState error={pix.error} onRetry={() => pix.refetch()} />
      </Screen>
    );
  if (pix.paid || !code) return <NothingToPay received={seenCode} nextDue={pix.nextDue} />;

  const overdue = !!pix.data.due?.overdue;
  return (
    <Screen
      footer={
        <Button
          label={copied ? 'Código copiado' : 'Copiar código Pix'}
          icon={copied ? Check : Copy}
          onPress={() => void Clipboard.setStringAsync(code.payload).then(() => setCopied(true))}
        />
      }
    >
      <Header title="Pagar com Pix" />
      <Sticker color={colors.purple} rounded={radius.xl} contentStyle={{ padding: spacing.lg, gap: spacing.xs }}>
        <Badge label={overdue ? 'Venceu' : 'Assinatura do mês'} color={overdue ? colors.category.coral : colors.category.mint} />
        <AppText variant="h1" color={colors.white}>
          {formatBRL(code.amountCents)}
        </AppText>
        {pix.data.due && (
          <AppText color={colors.purpleSoft}>
            {overdue ? 'Venceu em' : 'Pague até'} {shortDate(pix.data.due.dueDate)}
          </AppText>
        )}
      </Sticker>

      {__DEV__ && (
        <AppText center color={colors.danger} style={{ fontWeight: '800' }}>
          Versão de teste: não pague este código no aplicativo do banco.
        </AppText>
      )}
      <Sticker contentStyle={{ padding: spacing.lg, gap: spacing.md, alignItems: 'center' }}>
        <Image
          source={{ uri: `data:image/png;base64,${code.qrCodeBase64}` }}
          style={{ width: 200, height: 200 }}
          contentFit="contain"
          accessibilityLabel="QR code do Pix"
        />
        <AppText variant="small" color={colors.muted} numberOfLines={2} center selectable>
          {code.payload}
        </AppText>
      </Sticker>

      <AppText color={colors.muted}>
        Copie o código, abra o aplicativo do seu banco e escolha Pix copia e cola. Se preferir, leia o QR code com outro celular.
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }} accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.purple} />
        <AppText variant="small" style={{ flex: 1, fontWeight: '800' }}>
          Esperando o pagamento. Esta tela muda sozinha quando ele chegar.
        </AppText>
      </View>
    </Screen>
  );
}

function NothingToPay({ received, nextDue }: { received: boolean; nextDue: { dueDate: string; opensAt: string } | null }) {
  return (
    <Screen footer={<Button label="Ver pedidos" variant="secondary" icon={ArrowRight} onPress={() => router.replace('/work')} />}>
      <Header title="Pagar com Pix" />
      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg }}>
        <Sticker color={colors.yellow} rounded={radius.xl} contentStyle={{ padding: spacing.md, alignItems: 'center', width: 200 }}>
          <Image source={require('../../../../assets/images/hare-hello.png')} style={{ width: 150, height: 150 }} contentFit="contain" />
        </Sticker>
        <AppText variant="h1" center>
          {received ? 'Pix recebido!' : 'Nada para pagar agora'}
        </AppText>
        {nextDue && (
          <AppText color={colors.muted} center style={{ alignSelf: 'center', maxWidth: 320 }}>
            {received ? 'Sua assinatura está em dia. ' : ''}O próximo Pix vence em {shortDate(nextDue.dueDate)}, e o código aparece aqui em{' '}
            {shortDate(nextDue.opensAt)}.
          </AppText>
        )}
      </View>
    </Screen>
  );
}
