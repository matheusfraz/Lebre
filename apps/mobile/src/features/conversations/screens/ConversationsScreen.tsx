import type { ConversationSummary } from '@lebre/shared';
import { View } from 'react-native';
import { AppText, EmptyState, ErrorState, ListCard, Loading, SectionHeader, Sticker, SummaryPill, TabPage } from '@/components';
import { useSession } from '@/features/auth/session';
import { countWords } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { isUnread, useConversations } from '../api';
import { ChatRow } from '../components/ChatRow';

const countOf = (n: number) => countWords(n, 'conversa', 'conversas');

/** The chats with a new message first, in the card with the purple top, then the ones already read. */
export function ConversationsScreen() {
  const { me } = useSession();
  const list = useConversations();
  // People I blocked show only in Usuários bloqueados; unblocking brings the chat back.
  const chats = list.data?.filter((c) => !c.blockedByMe) ?? [];
  const unread = chats.filter((c) => isUnread(c, me?.id));
  const read = chats.filter((c) => !isUnread(c, me?.id));
  const rows = (some: ConversationSummary[]) => some.map((c) => <ChatRow key={c.id} chat={c} myId={me?.id} />);

  return (
    <TabPage
      page="chats"
      title="Conversas"
      speech={list.data && !chats.length ? 'Bora puxar assunto?' : undefined}
      below={
        chats.length > 0 && (
          <View style={{ alignItems: 'flex-start', gap: 6 }}>
            {unread.length ? (
              <SummaryPill label={countWords(unread.length, 'não lida', 'não lidas')} color={colors.purple} />
            ) : (
              <SummaryPill label="Tudo lido" color={colors.successSoft} />
            )}
            <SummaryPill label={countOf(chats.length)} color={colors.purpleLight} />
          </View>
        )
      }
      onRefresh={() => list.refetch()}
    >
      {chats.length ? (
        <>
          <ListCard shadow top={titleBar(unread.length > 0, unread.length || read.length)}>
            {rows(unread.length ? unread : read)}
          </ListCard>
          {unread.length > 0 && read.length > 0 && (
            <>
              <SectionHeader title="Já lidas" count={countOf(read.length)} />
              <ListCard>{rows(read)}</ListCard>
            </>
          )}
        </>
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

/** Yellow while someone waits for an answer, as an order that waits for a choice. */
const titleBar = (waiting: boolean, count: number) => ({
  color: waiting ? colors.yellow : colors.purpleLight,
  content: (
    <>
      <AppText variant="label" style={{ flex: 1 }}>
        {waiting ? 'Esperando você' : 'Já lidas'}
      </AppText>
      <AppText variant="label">{count}</AppText>
    </>
  ),
});
