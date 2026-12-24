import type { ConversationSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, CategoryIcon, EmptyState, ErrorState, ListCard, Loading, Sticker, TabPage } from '@/components';
import { useSession } from '@/features/auth/session';
import { useCategories } from '@/features/orders/api';
import { isDeleted, personName, timeAgo } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { isUnread, useConversations } from '../api';

/** What the hare says about the messages. */
function speechFor(chats: number, unread: number): string {
  if (unread) return unread === 1 ? 'Tem mensagem nova para você!' : `${unread} conversas com mensagem nova!`;
  return chats ? 'Tudo lido por aqui!' : 'Bora puxar assunto?';
}

export function ConversationsScreen() {
  const { me } = useSession();
  const list = useConversations();
  // People I blocked show only in Usuários bloqueados; unblocking brings the chat back.
  const chats = list.data?.filter((c) => !c.blockedByMe) ?? [];
  const unread = chats.filter((c) => isUnread(c, me?.id)).length;

  return (
    <TabPage
      page="chats"
      title="Conversas"
      speech={list.data && speechFor(chats.length, unread)}
      onRefresh={() => list.refetch()}
      refreshing={list.isRefetching}
    >
      {chats.length ? (
        <ListCard shadow>
          {chats.map((c) => (
            <ChatRow key={c.id} chat={c} myId={me?.id} />
          ))}
        </ListCard>
      ) : (
        <Sticker contentStyle={{ paddingHorizontal: spacing.lg }}>
          {list.isLoading ? (
            <Loading />
          ) : list.error ? (
            <ErrorState error={list.error} onRetry={() => list.refetch()} />
          ) : (
            <EmptyState
              title="Nenhuma conversa"
              message="Mande uma mensagem pelo perfil de um profissional, ou converse com quem te mandar um orçamento."
            />
          )}
        </Sticker>
      )}
    </TabPage>
  );
}

/** A chat in the list: photo with the category of the order on its corner, name, and the last message. */
function ChatRow({ chat: c, myId }: { chat: ConversationSummary; myId?: string }) {
  const categories = useCategories();
  const other = c.clientId === myId ? c.professional.user : c.client;
  const name = personName(other, 'Contato');
  const last = c.messages[0];
  const unread = isUnread(c, myId);
  // The chat brings only the name of the category; the list of categories has its icon.
  const slug = categories.data?.find((cat) => cat.name === c.order?.category.name)?.slug;
  const text = last ? (last.orderId ? `📋 ${last.text ?? 'Pedido'}` : (last.text ?? '📷 Foto')) : 'Diga oi!';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/chats/[id]', params: { id: c.id, name } })}
      accessibilityRole="button"
      accessibilityLabel={`${name}${c.order ? `, ${c.order.category.name}` : ''}${unread ? ', mensagem nova' : ''}. ${text}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.lg,
        paddingVertical: 14,
        paddingHorizontal: spacing.lg,
        backgroundColor: pressed || unread ? colors.lavender : 'transparent',
      })}
    >
      <View>
        <Avatar name={name} photoUrl={other.photoUrl} size={50} round deleted={isDeleted(other)} />
        {slug && (
          <View style={{ position: 'absolute', right: -9, bottom: -7 }}>
            <CategoryIcon slug={slug} size={26} />
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="h3" numberOfLines={1} style={{ flex: 1 }} color={isDeleted(other) ? colors.muted : undefined}>
            {name}
          </AppText>
          {last && (
            <AppText variant="small" color={unread ? colors.purpleDark : colors.muted} style={unread ? { fontWeight: '700' } : undefined}>
              {timeAgo(last.createdAt)}
            </AppText>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText
            numberOfLines={1}
            color={unread ? colors.text : colors.muted}
            style={{ flex: 1, fontSize: 15, fontWeight: unread ? '700' : '400' }}
          >
            {text}
          </AppText>
          {unread && <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: colors.purple }} />}
        </View>
      </View>
    </Pressable>
  );
}
