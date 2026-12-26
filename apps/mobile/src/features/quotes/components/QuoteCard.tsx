import { formatBRL, type Quote } from '@lebre/shared';
import { router } from 'expo-router';
import { BadgeCheck, CalendarClock, Star } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText, Avatar, Badge, Button, Sticker } from '@/components';
import { bookingStatusStyle, formatRating, formatWhen, isDeleted, personName, serviceFell } from '@/lib/format';
import { colors, spacing } from '@/theme';

interface QuoteCardProps {
  quote: Quote;
  onAccept?: () => void;
  onReject?: () => void;
  accepting?: boolean;
  actionsDisabled?: boolean;
}

export function QuoteCard({ quote, onAccept, onReject, accepting, actionsDisabled }: QuoteCardProps) {
  const { professional: p } = quote;
  // The service was cancelled or missed: the order may be open again, and this quote is only history.
  const fell = serviceFell(quote);
  const accepted = quote.status === 'ACCEPTED' && !fell;
  // Marked by the API every minute; checked here too, on a screen left open.
  const passed = quote.status === 'EXPIRED' || (quote.status === 'SENT' && new Date(quote.proposedStartDate).getTime() <= Date.now());
  const closed = quote.status === 'REJECTED' || quote.status === 'WITHDRAWN' || passed || fell;
  return (
    <Sticker
      color={accepted ? colors.successSoft : colors.white}
      style={{ opacity: closed ? 0.55 : 1 }}
      contentStyle={{ padding: spacing.lg, gap: spacing.md }}
    >
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        <Avatar name={p.user.name} photoUrl={p.user.photoUrl} size={52} deleted={isDeleted(p.user)} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <AppText variant="h3" numberOfLines={1} style={{ flexShrink: 1 }} color={isDeleted(p.user) ? colors.muted : undefined}>
              {personName(p.user)}
            </AppText>
            {p.verifiedAt && <BadgeCheck size={18} color={colors.ink} fill={colors.yellow} strokeWidth={2} />}
          </View>
          {p.metrics?.averageRating != null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Star size={14} color={colors.ink} fill={colors.yellow} strokeWidth={2} />
              <AppText variant="small" style={{ fontWeight: '800' }}>
                {formatRating(p.metrics.averageRating)}
              </AppText>
              <AppText variant="small" color={colors.muted}>
                ({p.metrics.ratingCount})
              </AppText>
            </View>
          ) : (
            <Badge label="Novo no Lebre" color={colors.category.mint} />
          )}
        </View>
        <AppText variant="h2" color={colors.purple}>
          {formatBRL(quote.amountCents)}
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <CalendarClock size={16} color={colors.muted} strokeWidth={2.5} />
        <AppText variant="small" color={colors.muted}>
          {passed ? 'Podia começar' : 'Pode começar'} {formatWhen(quote.proposedStartDate)}
        </AppText>
      </View>
      {quote.message && <AppText>“{quote.message}”</AppText>}

      {accepted && <Badge label="Orçamento aceito" color={colors.category.mint} />}
      {fell && quote.booking && <Badge {...bookingStatusStyle[quote.booking.status]} />}
      {quote.status === 'PAUSED' && <Badge label="Pausado: profissional com agenda cheia" color={colors.category.coral} />}
      {passed && onAccept && (
        <AppText variant="small" style={{ fontWeight: '700' }}>
          Esse horário já passou. Avisamos o profissional para mandar um novo.
        </AppText>
      )}
      {quote.status === 'SENT' && !passed && onAccept && (
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Button label="Aceitar" compact onPress={onAccept} loading={accepting} disabled={actionsDisabled} style={{ flex: 1 }} />
          <Button
            label="Ver perfil"
            compact
            variant="outline"
            onPress={() => router.push(`/professionals/${p.userId}`)}
            style={{ flex: 1 }}
          />
        </View>
      )}
      {quote.status === 'SENT' && !passed && onReject && (
        <Button label="Recusar" variant="danger" compact onPress={onReject} disabled={actionsDisabled} />
      )}
    </Sticker>
  );
}
