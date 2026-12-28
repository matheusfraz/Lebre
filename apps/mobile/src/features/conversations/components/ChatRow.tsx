import { formatBRL, type ConversationSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText, Avatar } from '@/components';
import { formatPastDay, formatSoon, formatTime, isDeleted, personName, sameDay } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { isUnread } from '../api';

/** Today the hour, "ontem", or the day. */
const whenOf = (iso: string) => (sameDay(new Date(iso), new Date()) ? formatTime(iso) : formatPastDay(iso).toLowerCase());

/** Where things stand with the person: the service, the quote or the order open between the two, or the ones they finished. */
function standingOf({ standing: s }: ConversationSummary, isClient: boolean): { label: string; color: string } | undefined {
  switch (s?.kind) {
    case 'SERVICE':
      if (s.completedByProAt) return { label: isClient ? 'Confirme se terminou' : 'Falta o cliente confirmar', color: colors.yellow };
      if (s.startedAt) return { label: 'Serviço em andamento', color: colors.success };
      return { label: `Serviço ${formatSoon(s.scheduledStart)}`, color: colors.success };
    case 'QUOTE':
      return { label: `Orçamento de ${formatBRL(s.amountCents)}`, color: colors.yellow };
    case 'ORDER':
      return { label: isClient ? 'Pedido aguardando resposta' : 'Pedido esperando seu orçamento', color: colors.yellow };
    case 'DONE':
      return { label: 'Serviço concluído', color: colors.purpleLight };
  }
}

/** A chat in the list: the person, the last message, and where things stand between the two. */
export function ChatRow({ chat: c, myId }: { chat: ConversationSummary; myId?: string }) {
  const isClient = c.clientId === myId;
  const other = isClient ? c.professional.user : c.client;
  const name = personName(other, 'Contato');
  const last = c.messages[0];
  const unread = isUnread(c, myId);
  // The history lines already say who did what; before my own words, "Você".
  const mine = last && last.authorId === myId && !last.event && !last.orderId;
  const text = last ? `${mine ? 'Você: ' : ''}${last.text ?? 'Foto'}` : 'Diga oi!';
  const standing = standingOf(c, isClient);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/chats/[id]', params: { id: c.id, name } })}
      accessibilityRole="button"
      accessibilityLabel={[name, unread && 'mensagem nova', text, standing?.label].filter(Boolean).join('. ')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        paddingVertical: 13,
        paddingHorizontal: 14,
        backgroundColor: pressed ? colors.lavender : 'transparent',
      })}
    >
      <Avatar name={name} photoUrl={other.photoUrl} size={50} round deleted={isDeleted(other)} />
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
          <AppText variant="h3" numberOfLines={1} style={{ flex: 1 }} color={isDeleted(other) ? colors.muted : undefined}>
            {name}
          </AppText>
          {last && (
            <AppText variant="small" color={unread ? colors.purpleDark : colors.muted} style={{ fontWeight: unread ? '700' : '400' }}>
              {whenOf(last.createdAt)}
            </AppText>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText
            numberOfLines={1}
            color={unread ? colors.text : colors.muted}
            style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: unread ? '700' : '400' }}
          >
            {text}
          </AppText>
          {unread && <UnreadCount count={Math.max(1, c._count.messages)} />}
        </View>
        {standing && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 1 }}>
            <View
              style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.ink, backgroundColor: standing.color }}
            />
            <AppText variant="small" numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>
              {standing.label}
            </AppText>
          </View>
        )}
      </View>
    </Pressable>
  );
}

function UnreadCount({ count }: { count: number }) {
  return (
    <View
      style={{
        minWidth: 22,
        height: 22,
        paddingHorizontal: 6,
        borderRadius: 11,
        backgroundColor: colors.purple,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText color={colors.white} maxFontSizeMultiplier={1} style={{ fontSize: 12.5, lineHeight: 17, fontWeight: '800' }}>
        {count > 99 ? '99+' : count}
      </AppText>
    </View>
  );
}
