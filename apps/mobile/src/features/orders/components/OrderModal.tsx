import { type Href, router } from 'expo-router';
import { ExternalLink, Send, X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText, Badge, Button, ErrorState, Loading } from '@/components';
import { useSession } from '@/features/auth/session';
import { orderStatusFor, orderStatusForPro } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';
import { useOrder } from '../api';
import { OrderInfo } from './OrderInfo';
import { PhotoGallery } from './PhotoGallery';

interface OrderModalProps {
  orderId: string | null;
  onClose: () => void;
  /** Opened from the screen of the order itself or of its service: no button to go there. */
  here?: boolean;
}

/** Order details over the chat, opened from the order card in the conversation, or over the screen that shows it in one line. */
export function OrderModal({ orderId, onClose, here }: OrderModalProps) {
  const { height } = useWindowDimensions();
  return (
    <Modal visible={!!orderId} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(17,17,20,0.55)' }]}
          accessibilityLabel="Fechar"
        />
        <View
          style={{
            maxHeight: height * 0.88,
            backgroundColor: colors.lavender,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            borderWidth: 2.5,
            borderBottomWidth: 0,
            borderColor: colors.ink,
            width: '100%',
            maxWidth: 720,
            alignSelf: 'center',
          }}
        >
          {orderId && <Content orderId={orderId} onClose={onClose} here={here} />}
        </View>
      </View>
    </Modal>
  );
}

function Content({ orderId, onClose, here }: { orderId: string; onClose: () => void; here?: boolean }) {
  const { me } = useSession();
  const order = useOrder(orderId);

  function go(path: Href) {
    onClose();
    router.push(path);
  }

  const o = order.data;
  const isOwner = !!o && o.clientId === me?.id;
  const status = o ? (isOwner ? orderStatusFor(o) : orderStatusForPro(o)) : null;
  const canQuote = !!o && !isOwner && (o.status === 'OPEN' || o.status === 'NEGOTIATING') && !o.myQuote && !o.declinedAt;

  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: spacing.lg,
          paddingBottom: spacing.sm,
        }}
      >
        <AppText variant="h2">Pedido</AppText>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fechar pedido"
          hitSlop={8}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            borderWidth: 2.5,
            borderColor: colors.ink,
            backgroundColor: colors.white,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <X size={22} color={colors.ink} strokeWidth={2.5} />
        </Pressable>
      </View>
      {order.isLoading ? (
        <Loading />
      ) : order.error || !o ? (
        <ErrorState error={order.error} onRetry={() => order.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: 0, gap: spacing.md, paddingBottom: spacing.xxl }}>
          {status && !here && <Badge label={status.label} color={status.color} icon={status.icon} />}
          <OrderInfo order={o} viewer={isOwner ? 'client' : 'professional'} />
          {o.photoUrls.length > 0 && <PhotoGallery photos={o.photoUrls} />}
          {here ? null : canQuote ? (
            <Button label="Enviar orçamento" icon={Send} variant="secondary" onPress={() => go(`/pro/quote/${o.id}`)} />
          ) : (
            <Button label="Abrir pedido" icon={ExternalLink} variant="outline" onPress={() => go(`/orders/${o.id}`)} />
          )}
        </ScrollView>
      )}
    </>
  );
}
