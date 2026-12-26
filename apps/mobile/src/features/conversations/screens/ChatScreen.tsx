import type { Message, MessageEvent } from '@lebre/shared';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Ban,
  ChevronRight,
  UserX,
  ShieldBan,
  CircleX,
  ClipboardList,
  ClipboardPlus,
  Clock,
  Handshake,
  Info,
  Receipt,
  SendHorizontal,
  Undo2,
  UserRound,
  XCircle,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, FlatList, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  GridBackground,
  Header,
  IconButton,
  KeyboardFit,
  Loading,
  useAndroidKeyboardOpen,
} from '@/components';
import { useSession } from '@/features/auth/session';
import { useBooking } from '@/features/bookings/api';
import { OrderModal } from '@/features/orders/components/OrderModal';
import { ApiError } from '@/lib/api';
import { useQuietConversation } from '@/lib/push';
import { bookingStatusFor, firstName, isDeleted, personName } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';
import { useBlockActions } from '@/features/safety/hooks/useBlockActions';
import { useConversations, useMessages, useSendMessage } from '../api';

const time = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function ChatScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { me } = useSession();
  const conversations = useConversations();
  const messages = useMessages(id);
  const send = useSendMessage(id);
  useQuietConversation(id);
  const [text, setText] = useState('');
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const typing = useAndroidKeyboardOpen();

  const conversation = conversations.data?.find((c) => c.id === id);
  // Both sides can open the other's profile from here; only the client side can make an order.
  const isClient = !!conversation && conversation.clientId === me?.id;
  const other = conversation ? (isClient ? conversation.professional.user : conversation.client) : null;
  // The other side deleted the account: the history stays readable, but nothing new can be sent or ordered.
  const gone = isDeleted(other);
  const otherName = other ? personName(other) : name;
  // One of the two blocked the other: same as a deleted account, the history stays without a composer.
  const blocked = !!conversation?.blocked;
  const closed = gone || blocked;
  const { confirmUnblock } = useBlockActions();

  function submit() {
    const value = text.trim();
    if (!value) return;
    setText('');
    send.mutate(value, {
      onError: (e) => {
        // The text comes back to the box, so nothing typed is lost.
        setText(value);
        if (e instanceof ApiError && e.status === 409)
          Alert.alert('Conta excluída', 'Esta pessoa excluiu a conta e não recebe mais mensagens.');
        else if (e instanceof ApiError && e.status === 403)
          Alert.alert('Mensagem não enviada', 'Não é possível mandar mensagens nesta conversa.');
        else Alert.alert('Mensagem não enviada', 'Tente de novo em instantes.');
      },
    });
  }

  // One order or service at a time with the same professional.
  const busy = !!conversation?.activeDeal;

  function makeOrder() {
    if (!conversation || busy) return;
    router.push({ pathname: '/orders/new', params: { professionalId: conversation.professionalId, name: otherName ?? '', from: 'chat' } });
  }

  const profileLabel = isClient ? 'Ver perfil do profissional' : 'Ver perfil do cliente';
  function openProfile() {
    if (!conversation) return;
    router.push(
      isClient
        ? { pathname: '/professionals/[id]', params: { id: conversation.professionalId } }
        : { pathname: '/users/[id]', params: { id: conversation.clientId } },
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <GridBackground />
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        <KeyboardFit>
          <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.sm }}>
            <Header
              title={otherName || 'Conversa'}
              avatar={other && <Avatar name={otherName} photoUrl={other.photoUrl} size={44} round deleted={gone} />}
              onTitlePress={conversation && !gone ? openProfile : undefined}
              titlePressLabel={`${otherName}. ${profileLabel}`}
              right={
                conversation && !gone ? <IconButton icon={UserRound} label={profileLabel} size={48} onPress={openProfile} /> : undefined
              }
            />
          </View>
          {gone && (
            <View
              style={{
                marginHorizontal: spacing.xl,
                flexDirection: 'row',
                gap: spacing.sm,
                alignItems: 'center',
                backgroundColor: colors.gridLine,
                borderWidth: 2,
                borderColor: colors.ink,
                borderRadius: radius.md,
                padding: spacing.md,
              }}
            >
              <UserX size={18} color={colors.ink} strokeWidth={2.5} />
              <AppText variant="small" style={{ flex: 1 }}>
                Esta pessoa excluiu a conta. A conversa fica guardada para você, mas não dá para mandar mensagens nem fazer pedidos.
              </AppText>
            </View>
          )}
          {blocked && !gone && (
            <View
              style={{
                marginHorizontal: spacing.xl,
                gap: spacing.sm,
                backgroundColor: colors.gridLine,
                borderWidth: 2,
                borderColor: colors.ink,
                borderRadius: radius.md,
                padding: spacing.md,
              }}
            >
              <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                <ShieldBan size={18} color={colors.ink} strokeWidth={2.5} />
                <AppText variant="small" style={{ flex: 1 }}>
                  {conversation?.blockedByMe
                    ? 'Você bloqueou esta pessoa. A conversa fica guardada, mas ninguém manda mensagens nem pedidos.'
                    : 'Não é possível responder a esta conversa. Ela fica guardada para você.'}
                </AppText>
              </View>
              {conversation?.blockedByMe && (
                <Button
                  label="Desbloquear"
                  variant="secondary"
                  compact
                  onPress={() =>
                    confirmUnblock({ id: isClient ? conversation.professionalId : conversation.clientId, name: otherName ?? null })
                  }
                />
              )}
            </View>
          )}
          {conversation && !isClient && !closed && (
            <View
              style={{
                marginHorizontal: spacing.xl,
                flexDirection: 'row',
                gap: spacing.sm,
                alignItems: 'center',
                backgroundColor: colors.yellowSoft,
                borderWidth: 2,
                borderColor: colors.ink,
                borderRadius: radius.md,
                padding: spacing.md,
              }}
            >
              <Info size={18} color={colors.ink} strokeWidth={2.5} />
              <AppText variant="small" style={{ flex: 1 }}>
                Feche o serviço pelo orçamento: só assim ele conta no seu histórico e nas suas avaliações.
              </AppText>
            </View>
          )}
          {messages.isLoading ? (
            <Loading />
          ) : (
            <FlatList
              data={messages.data}
              keyExtractor={(m) => m.id}
              // Newest first, drawn from the bottom: the last messages stay in view when one arrives or the keyboard opens.
              // Off while empty, or the text below would show upside down.
              inverted={!!messages.data?.length}
              // A short conversation starts at the top of the screen.
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', padding: spacing.xl, gap: spacing.sm }}
              onEndReached={() => {
                if (messages.hasNextPage && !messages.isFetchingNextPage) void messages.fetchNextPage();
              }}
              ListFooterComponent={messages.isFetchingNextPage ? <Loading /> : undefined}
              ListEmptyComponent={
                <AppText color={colors.muted} center>
                  {isClient ? 'Tire suas dúvidas com o profissional. Quando quiser, toque em "Fazer pedido".' : 'Nenhuma mensagem ainda.'}
                </AppText>
              }
              renderItem={({ item }) =>
                item.event ? (
                  <EventNote
                    message={item}
                    onPress={
                      item.bookingId
                        ? () => router.push(`/bookings/${item.bookingId}`)
                        : item.orderId
                          ? () => setOpenOrder(item.orderId)
                          : undefined
                    }
                  />
                ) : item.bookingId ? (
                  <BookingBubble message={item} bookingId={item.bookingId} />
                ) : item.orderId ? (
                  <OrderBubble message={item} mine={item.authorId === me?.id} onPress={() => setOpenOrder(item.orderId)} />
                ) : (
                  <TextBubble message={item} mine={item.authorId === me?.id} />
                )
              }
            />
          )}
          {/* On Android the button leaves the little room above the keyboard to the messages. */}
          {isClient && !closed && !typing && (
            <View style={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>
              <Button label="Fazer pedido" icon={ClipboardPlus} variant="secondary" compact onPress={makeOrder} disabled={busy} />
              {busy && (
                <AppText variant="small" color={colors.muted} center>
                  Você já tem um pedido ativo com {firstName(otherName) || 'este profissional'}. Dá para fazer outro quando ele for
                  cancelado, expirar ou o serviço for concluído.
                </AppText>
              )}
            </View>
          )}
          {!closed && (
            <View
              style={{
                flexDirection: 'row',
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                alignItems: 'flex-end',
              }}
            >
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Escreva uma mensagem"
                placeholderTextColor={colors.subtle}
                multiline
                style={{
                  flex: 1,
                  minHeight: 50,
                  maxHeight: 120,
                  borderWidth: 2.5,
                  borderColor: colors.ink,
                  borderRadius: radius.lg,
                  backgroundColor: colors.white,
                  paddingHorizontal: spacing.lg,
                  paddingTop: 13,
                  fontSize: 16,
                  color: colors.text,
                }}
              />
              <Pressable onPress={submit} accessibilityRole="button" accessibilityLabel="Enviar" disabled={!text.trim()}>
                <View
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: radius.md,
                    borderWidth: 2.5,
                    borderColor: colors.ink,
                    backgroundColor: text.trim() ? colors.yellow : colors.white,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <SendHorizontal size={22} color={colors.ink} strokeWidth={2.5} />
                </View>
              </Pressable>
            </View>
          )}
        </KeyboardFit>
      </SafeAreaView>
      <OrderModal orderId={openOrder} onClose={() => setOpenOrder(null)} />
    </View>
  );
}

function TextBubble({ message: m, mine }: { message: Message; mine: boolean }) {
  return (
    <View
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '80%',
        backgroundColor: mine ? colors.purple : colors.white,
        borderWidth: 2,
        borderColor: colors.ink,
        borderRadius: radius.lg,
        borderBottomRightRadius: mine ? 6 : radius.lg,
        borderBottomLeftRadius: mine ? radius.lg : 6,
        padding: spacing.md,
        gap: 4,
      }}
    >
      {m.photoUrl && <Image source={{ uri: m.photoUrl }} style={{ width: 200, height: 200, borderRadius: radius.md }} />}
      {m.text && <AppText color={mine ? colors.white : colors.text}>{m.text}</AppText>}
      <AppText variant="caption" color={mine ? colors.purpleSoft : colors.subtle} style={{ alignSelf: 'flex-end', fontWeight: '500' }}>
        {time(m.createdAt)}
      </AppText>
    </View>
  );
}

const EVENT_STYLE: Record<MessageEvent, { icon: LucideIcon; color: string }> = {
  QUOTE_SENT: { icon: Receipt, color: colors.lavender },
  QUOTE_REJECTED: { icon: XCircle, color: colors.white },
  QUOTE_WITHDRAWN: { icon: Undo2, color: colors.white },
  ORDER_EXPIRED: { icon: Clock, color: colors.yellowSoft },
  ORDER_DECLINED: { icon: Ban, color: colors.category.coral },
  ORDER_CANCELLED: { icon: CircleX, color: colors.category.coral },
  BOOKING_CANCELLED: { icon: CircleX, color: colors.category.coral },
};

/**
 * A step of an order kept in the chat (quote sent, order expired or cancelled...), centered so it reads
 * as a record and not as someone's message. The text already says who did it and why.
 */
function EventNote({ message: m, onPress }: { message: Message; onPress?: () => void }) {
  const { icon: Icon, color } = EVENT_STYLE[m.event!];
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      style={{ alignSelf: 'center', maxWidth: '92%', marginVertical: 2 }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          backgroundColor: color,
          borderWidth: 2,
          borderColor: colors.ink,
          borderRadius: radius.md,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.md,
        }}
      >
        <Icon size={18} color={colors.ink} strokeWidth={2.5} style={{ flexShrink: 0 }} />
        <AppText variant="small" style={{ flexShrink: 1, fontWeight: '700' }}>
          {m.text}
        </AppText>
        <AppText variant="caption" style={{ fontWeight: '500' }}>
          {time(m.createdAt)}
        </AppText>
      </View>
    </Pressable>
  );
}

/** The order made from this chat, in yellow so it stands out from normal messages. Tap to see it. */
function OrderBubble({ message: m, mine, onPress }: { message: Message; mine: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${m.text ?? 'Pedido'}. Ver detalhes`}
      style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%' }}
    >
      <View
        style={{
          backgroundColor: colors.yellow,
          borderWidth: 2.5,
          borderColor: colors.ink,
          borderRadius: radius.lg,
          borderBottomRightRadius: mine ? 6 : radius.lg,
          borderBottomLeftRadius: mine ? radius.lg : 6,
          padding: spacing.md,
          gap: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: radius.sm,
              borderWidth: 2,
              borderColor: colors.ink,
              backgroundColor: colors.white,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ClipboardList size={20} color={colors.ink} strokeWidth={2.5} />
          </View>
          <View style={{ flexShrink: 1 }}>
            <AppText variant="caption">{mine ? 'VOCÊ FEZ UM PEDIDO' : 'NOVO PEDIDO PARA VOCÊ'}</AppText>
            <AppText variant="h3">{m.text ?? 'Pedido'}</AppText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
          <AppText variant="small" style={{ flex: 1, fontWeight: '800' }}>
            Toque para ver os detalhes
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <AppText variant="caption" style={{ fontWeight: '500' }}>
              {time(m.createdAt)}
            </AppText>
            <ChevronRight size={16} color={colors.ink} strokeWidth={2.5} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

/** The quote the client accepted. Its status follows the service, up to "Serviço concluído". Tap to open it. */
function BookingBubble({ message: m, bookingId }: { message: Message; bookingId: string }) {
  const { me } = useSession();
  const booking = useBooking(bookingId);
  const status = booking.data ? bookingStatusFor(booking.data, booking.data.clientId === me?.id) : null;
  return (
    <Pressable
      onPress={() => router.push(`/bookings/${bookingId}`)}
      accessibilityRole="button"
      accessibilityLabel={`${m.text ?? 'Orçamento aceito'}. Ver serviço`}
      style={{ alignSelf: 'center', width: '92%' }}
    >
      <View
        style={{
          backgroundColor: status?.color ?? colors.successSoft,
          borderWidth: 2.5,
          borderColor: colors.ink,
          borderRadius: radius.lg,
          padding: spacing.md,
          gap: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: radius.sm,
              borderWidth: 2,
              borderColor: colors.ink,
              backgroundColor: colors.white,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Handshake size={20} color={colors.ink} strokeWidth={2.5} />
          </View>
          <View style={{ flexShrink: 1 }}>
            <AppText variant="caption">ORÇAMENTO ACEITO</AppText>
            <AppText variant="h3">{m.text ?? 'Orçamento aceito'}</AppText>
          </View>
        </View>
        {/* A long status leaves no room beside it: the time and the arrow go to the next line, never over the border. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
          {status && <Badge label={status.label} color={colors.white} icon={status.icon} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: 'auto' }}>
            <AppText variant="caption" style={{ fontWeight: '500' }}>
              {time(m.createdAt)}
            </AppText>
            <ChevronRight size={16} color={colors.ink} strokeWidth={2.5} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}
