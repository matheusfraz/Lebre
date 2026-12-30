import { Lock, TriangleAlert } from 'lucide-react-native';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText, Button, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { colors, spacing } from '@/theme';
import { lastDay, useCloseNotice } from '../api';

/** A warning or suspension the person has not read yet, over the tabs. One at a time, and only "Entendi" closes it. */
export function AccountNotice() {
  const notice = useSession().me?.notices?.[0];
  const close = useCloseNotice();
  const { height } = useWindowDimensions();
  if (!notice) return null;
  const suspended = notice.kind === 'SUSPENSION';
  const Icon = suspended ? Lock : TriangleAlert;
  const done = () => close.mutate(notice);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={done} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'center', padding: spacing.xl }}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(17,17,20,0.55)' }]} />
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
          <Sticker
            top={{
              color: suspended ? colors.category.coral : colors.yellow,
              content: (
                <>
                  <Icon size={22} color={colors.ink} strokeWidth={2.75} />
                  <AppText variant="h3" style={{ flex: 1 }}>
                    {suspended ? 'Conta suspensa' : 'Aviso do Lebre'}
                  </AppText>
                </>
              ),
            }}
            contentStyle={{ padding: spacing.xl, gap: spacing.lg }}
          >
            <ScrollView style={{ maxHeight: height * 0.45 }} contentContainerStyle={{ gap: spacing.md }}>
              {suspended && notice.endsAt && <AppText variant="h2">Até {lastDay(notice.endsAt)}</AppText>}
              <AppText>{notice.reason}</AppText>
              <AppText variant="small" color={colors.muted}>
                {suspended
                  ? 'Até lá você não faz pedidos nem manda orçamentos, e o que estava em aberto foi cancelado. Os serviços já marcados continuam. Depois a conta volta sozinha.'
                  : 'Sua conta continua normal. Se isso se repetir, ela pode ser suspensa.'}
              </AppText>
            </ScrollView>
            <Button label="Entendi" onPress={done} />
          </Sticker>
        </View>
      </View>
    </Modal>
  );
}
