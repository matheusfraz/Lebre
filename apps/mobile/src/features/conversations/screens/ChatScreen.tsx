import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ClipboardPlus, Info, SendHorizontal, ShieldBan, UserRound, UserX, type LucideIcon } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert, FlatList, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppText,
  Avatar,
  Button,
  GridBackground,
  Header,
  IconButton,
  KeyboardFit,
  Loading,
  PAGE_MARGIN,
  useAndroidLetterSize,
} from '@/components';
import { useSession } from '@/features/auth/session';
import { useBookingsWith } from '@/features/bookings/api';
import { OrderModal } from '@/features/orders/components/OrderModal';
import { useBlockActions } from '@/features/safety/hooks/useBlockActions';
import { ApiError } from '@/lib/api';
import { isDeleted, personName } from '@/lib/format';
import { useQuietConversation } from '@/lib/push';
import { border, colors, pageStyles, radius, spacing } from '@/theme';
import { useConversations, useMessages, useSendMessage } from '../api';
import { ChatServices } from '../components/ChatServices';
import { ChatTabs, type ChatTab } from '../components/ChatTabs';
import { HistoryLine } from '../components/HistoryLine';
import { TextBubble } from '../components/TextBubble';
import { timelineOf, type TimelineItem } from '../timeline';

/**
 * The chat with one person, in two tabs: "Mensagens", with each step of their orders in a thin line between the messages,
 * and "Serviços", with everything booked and done between the two.
 */
export function ChatScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { me } = useSession();
  const conversations = useConversations();
  const messages = useMessages(id);
  const send = useSendMessage(id);
  useQuietConversation(id);
  const [text, setText] = useState('');
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const [tab, setTab] = useState<ChatTab>('messages');
  const focused = useIsFocused();
  const look = pageStyles.chats;

  const conversation = conversations.data?.find((c) => c.id === id);
  // Both sides can open the other's profile from here.
  const isClient = !!conversation && conversation.clientId === me?.id;
  const other = conversation ? (isClient ? conversation.professional.user : conversation.client) : null;
  // The other side deleted the account: the history stays readable, but nothing new can be sent or ordered.
  const gone = isDeleted(other);
  const otherName = other ? personName(other) : name;
  // One of the two blocked the other: same as a deleted account, the history stays without a composer.
  const blocked = !!conversation?.blocked;
  const closed = gone || blocked;
  const { confirmUnblock } = useBlockActions();
  const side = isClient ? 'client' : 'professional';
  const services = useBookingsWith(side, conversation && (isClient ? conversation.professionalId : conversation.clientId));

  const timeline = useMemo(
    () =>
      timelineOf({
        messages: messages.data ?? [],
        services: services.data ?? [],
        hasOlder: messages.hasNextPage,
        myId: me?.id,
        otherName,
      }),
    [messages.data, messages.hasNextPage, services.data, me?.id, otherName],
  );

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
        else if (e instanceof ApiError && e.code === 'account_suspended') Alert.alert('Mensagem não enviada', e.message);
        else if (e instanceof ApiError && e.status === 403)
          Alert.alert('Mensagem não enviada', 'Não é possível mandar mensagens nesta conversa.');
        else Alert.alert('Mensagem não enviada', 'Tente de novo em instantes.');
      },
    });
  }

  // One order or service at a time with the same professional.
  const deal = conversation?.myDeal;

  function makeOrder() {
    if (!conversation) return;
    if (deal) {
      const { orderId, bookingId } = deal;
      Alert.alert(
        'Um pedido por vez',
        `Você já tem um ${bookingId ? 'serviço' : 'pedido'} em andamento com ${otherName}. Quando ele terminar, dá para fazer outro.`,
        [
          { text: 'Fechar', style: 'cancel' },
          bookingId
            ? { text: 'Ver serviço', onPress: () => router.push(`/bookings/${bookingId}`) }
            : { text: 'Ver pedido', onPress: () => setOpenOrder(orderId) },
        ],
      );
      return;
    }
    router.push({
      pathname: '/orders/new',
      params: isClient
        ? { professionalId: conversation.professionalId, name: otherName ?? '', from: 'chat' }
        : // The client of this chat is also a professional: the order goes to the chat where I am the client.
          { professionalId: conversation.clientId, name: otherName ?? '', from: 'other-chat' },
    });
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

  function openHistory(item: Extract<TimelineItem, { type: 'history' }>) {
    if (item.bookingId) return () => router.push(`/bookings/${item.bookingId}`);
    if (item.orderId) return () => setOpenOrder(item.orderId);
    return undefined;
  }

  return (
    <View style={{ flex: 1 }}>
      <GridBackground />
      {focused && <StatusBar style={look.statusBar} />}
      <SafeAreaView
        edges={['top']}
        style={{ overflow: 'hidden', backgroundColor: look.color, borderBottomWidth: border.width, borderColor: border.color }}
      >
        <GridBackground color={look.color} line={look.gridLine} />
        <View style={{ paddingHorizontal: PAGE_MARGIN, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.md }}>
          <Header
            title={otherName || 'Conversa'}
            color={look.onColor}
            small
            avatar={other && <Avatar name={otherName} photoUrl={other.photoUrl} size={44} round deleted={gone} />}
            onTitlePress={conversation && !gone ? openProfile : undefined}
            titlePressLabel={`${otherName}. ${profileLabel}`}
            right={conversation && !gone ? <IconButton icon={UserRound} label={profileLabel} size={44} onPress={openProfile} /> : undefined}
          />
          <ChatTabs value={tab} onChange={setTab} services={services.data?.length ?? 0} />
        </View>
      </SafeAreaView>
      <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
        {tab === 'services' ? (
          <ChatServices services={services} side={side} />
        ) : (
          <KeyboardFit>
            {gone && (
              <Notice icon={UserX}>
                Esta pessoa excluiu a conta. A conversa fica guardada para você, mas não dá para mandar mensagens nem fazer pedidos.
              </Notice>
            )}
            {blocked && !gone && (
              <Notice
                icon={ShieldBan}
                action={
                  conversation?.blockedByMe && (
                    <Button
                      label="Desbloquear"
                      variant="secondary"
                      compact
                      onPress={() =>
                        confirmUnblock({ id: isClient ? conversation.professionalId : conversation.clientId, name: otherName ?? null })
                      }
                    />
                  )
                }
              >
                {conversation?.blockedByMe
                  ? 'Você bloqueou esta pessoa. A conversa fica guardada, mas ninguém manda mensagens nem pedidos.'
                  : 'Não é possível responder a esta conversa. Ela fica guardada para você.'}
              </Notice>
            )}
            {/* Only until their first service: after it, the professional knows how it works. */}
            {conversation && !isClient && !closed && services.data?.length === 0 && (
              <Notice icon={Info} color={colors.yellowSoft}>
                Feche o serviço pelo orçamento: só assim ele conta no seu histórico e nas suas avaliações.
              </Notice>
            )}
            {messages.isLoading ? (
              <Loading />
            ) : (
              <FlatList
                data={timeline}
                keyExtractor={(item) => item.id}
                // Newest first, drawn from the bottom: the last messages stay in view when one arrives or the keyboard opens.
                // Off while empty, or the text below would show upside down.
                inverted={!!timeline.length}
                // A short conversation starts at the top of the screen.
                contentContainerStyle={{
                  flexGrow: 1,
                  justifyContent: 'flex-end',
                  paddingHorizontal: PAGE_MARGIN,
                  paddingVertical: spacing.lg,
                  gap: spacing.sm,
                }}
                onEndReached={() => {
                  if (messages.hasNextPage && !messages.isFetchingNextPage) void messages.fetchNextPage();
                }}
                ListFooterComponent={messages.isFetchingNextPage ? <Loading /> : undefined}
                ListEmptyComponent={
                  <AppText color={colors.muted} center>
                    {isClient
                      ? 'Tire suas dúvidas com o profissional. Para fazer um pedido, toque no botão ao lado do enviar.'
                      : 'Nenhuma mensagem ainda.'}
                  </AppText>
                }
                renderItem={({ item }) =>
                  item.type === 'day' ? (
                    <AppText variant="small" color={colors.muted} center style={{ fontWeight: '800', marginTop: spacing.xs }}>
                      {item.label}
                    </AppText>
                  ) : item.type === 'history' ? (
                    <HistoryLine item={item} onPress={openHistory(item)} />
                  ) : (
                    <TextBubble message={item.message} mine={item.message.authorId === me?.id} />
                  )
                }
              />
            )}
            {!closed && (
              <Composer
                text={text}
                onChange={setText}
                onSend={submit}
                onOrder={conversation?.canOrder ? makeOrder : undefined}
                orderOpen={!!deal}
              />
            )}
          </KeyboardFit>
        )}
      </SafeAreaView>
      <OrderModal orderId={openOrder} onClose={() => setOpenOrder(null)} />
    </View>
  );
}

/** Something about the whole chat, over the messages. */
function Notice({
  icon: Icon,
  color = colors.gridLine,
  action,
  children,
}: {
  icon: LucideIcon;
  color?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        marginHorizontal: PAGE_MARGIN,
        marginTop: spacing.md,
        gap: spacing.sm,
        backgroundColor: color,
        borderWidth: 2,
        borderColor: colors.ink,
        borderRadius: radius.md,
        padding: spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
        <Icon size={18} color={colors.ink} strokeWidth={2.5} />
        <AppText variant="small" style={{ flex: 1 }}>
          {children}
        </AppText>
      </View>
      {action}
    </View>
  );
}

/** The box to write in. With a small button that starts an order, when the other side offers services. */
function Composer({
  text,
  onChange,
  onSend,
  onOrder,
  orderOpen,
}: {
  text: string;
  onChange: (text: string) => void;
  onSend: () => void;
  onOrder?: () => void;
  /** An order or service is still open between the two: the button is quieter, and tells why when tapped. */
  orderOpen: boolean;
}) {
  const empty = !text.trim();
  const letters = useAndroidLetterSize();
  return (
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
        allowFontScaling={letters === undefined}
        value={text}
        onChangeText={onChange}
        placeholder="Mensagem"
        placeholderTextColor={colors.subtle}
        multiline
        style={{
          flex: 1,
          minHeight: 50,
          maxHeight: 120,
          borderWidth: border.width,
          borderColor: border.color,
          borderRadius: radius.lg,
          backgroundColor: colors.white,
          paddingHorizontal: spacing.lg,
          paddingTop: 13,
          fontSize: 16 * (letters ?? 1),
          color: colors.text,
        }}
      />
      {onOrder && (
        <ComposerButton
          icon={ClipboardPlus}
          label="Fazer pedido"
          onPress={onOrder}
          background={orderOpen ? colors.white : colors.purple}
          color={orderOpen ? colors.subtle : colors.white}
        />
      )}
      <ComposerButton
        icon={SendHorizontal}
        label="Enviar"
        onPress={onSend}
        disabled={empty}
        background={empty ? colors.white : colors.yellow}
        color={colors.ink}
      />
    </View>
  );
}

function ComposerButton({
  icon: Icon,
  label,
  onPress,
  disabled,
  background,
  color,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  background: string;
  color: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} disabled={disabled}>
      <View
        style={{
          width: 50,
          height: 50,
          borderRadius: radius.md,
          borderWidth: border.width,
          borderColor: border.color,
          backgroundColor: background,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={22} color={color} strokeWidth={2.5} />
      </View>
    </Pressable>
  );
}
