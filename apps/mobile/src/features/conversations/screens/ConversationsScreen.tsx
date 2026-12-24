import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText, Avatar, EmptyState, ErrorState, Loading, Screen, Sticker } from '@/components';
import { useSession } from '@/features/auth/session';
import { isDeleted, personName, timeAgo } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { useConversations } from '../api';

export function ConversationsScreen() {
  const { me } = useSession();
  const list = useConversations();
  // People I blocked show only in Usuários bloqueados; unblocking brings the chat back.
  const chats = list.data?.filter((c) => !c.blockedByMe) ?? [];

  return (
    <Screen onRefresh={() => list.refetch()} refreshing={list.isRefetching}>
      <AppText variant="h1">Conversas</AppText>
      {list.isLoading ? (
        <Loading />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !chats.length ? (
        <EmptyState
          title="Nenhuma conversa"
          message="Mande uma mensagem pelo perfil de um profissional, ou converse com quem te mandar um orçamento."
        />
      ) : (
        chats.map((c) => {
          const other = c.clientId === me?.id ? c.professional.user : c.client;
          const otherName = personName(other, 'Contato');
          const last = c.messages[0];
          const unread = !!last && last.authorId !== me?.id && !last.readAt;
          return (
            <Pressable
              key={c.id}
              onPress={() => router.push({ pathname: '/chats/[id]', params: { id: c.id, name: otherName } })}
              accessibilityRole="button"
            >
              <Sticker contentStyle={{ padding: spacing.lg, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                <Avatar name={otherName} photoUrl={other.photoUrl} size={52} round deleted={isDeleted(other)} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <AppText variant="h3" numberOfLines={1} style={{ flex: 1 }} color={isDeleted(other) ? colors.muted : undefined}>
                      {otherName}
                    </AppText>
                    {last && (
                      <AppText variant="small" color={colors.muted}>
                        {timeAgo(last.createdAt)}
                      </AppText>
                    )}
                  </View>
                  <AppText variant="small" color={colors.purple} style={{ fontWeight: '700' }}>
                    {c.order?.category.name ?? 'Conversa direta'}
                  </AppText>
                  <AppText numberOfLines={1} color={unread ? colors.text : colors.muted} style={unread ? { fontWeight: '800' } : undefined}>
                    {last ? (last.orderId ? `📋 ${last.text ?? 'Pedido'}` : (last.text ?? '📷 Foto')) : 'Diga oi!'}
                  </AppText>
                </View>
                {unread && (
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: colors.purple,
                      borderWidth: 2,
                      borderColor: colors.ink,
                    }}
                  />
                )}
              </Sticker>
            </Pressable>
          );
        })
      )}
    </Screen>
  );
}
