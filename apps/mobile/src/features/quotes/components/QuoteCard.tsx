import { formatBRL, type Quote } from '@lebre/shared';
import { router } from 'expo-router';
import { CalendarClock } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Badge, Button, ConfirmModal, KeptBadge, PersonRow, Sticker } from '@/components';
import { bookingStatusStyle, firstName, formatSchedule, formatStarts, isDeleted, personName, serviceFell } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { QuoteDay } from './QuoteDay';
import { StartOptions } from './StartOptions';

interface QuoteCardProps {
  quote: Quote;
  /** The answer to a direct order: a yes or no to one person, instead of a choice among several. */
  direct?: boolean;
  shadow?: boolean;
  /** The day and hour picked in this quote, when it offers more than one. */
  picked?: string;
  onPick?: (start: string) => void;
  onAccept?: (start: string) => void;
  /** Only for a direct order. */
  onReject?: () => void;
  accepting?: boolean;
  actionsDisabled?: boolean;
}

/** Still in the running: not refused, withdrawn, left without a day and hour to pick or whose service did not happen. */
export const isActiveQuote = (q: Quote) => ['SENT', 'PAUSED', 'ACCEPTED'].includes(q.status) && !serviceFell(q) && !ranOut(q);

/** The API already leaves out the ones that passed; checked here too, on a screen left open. */
const openStarts = (q: Quote) => (q.status === 'SENT' ? q.starts.filter((s) => new Date(s).getTime() > Date.now()) : q.starts);
const ranOut = (q: Quote) => q.status === 'EXPIRED' || (q.status === 'SENT' && !openStarts(q).length);

/**
 * A quote as the client sees it: who sent it, the price, the message and when, with the buttons to answer it. With more
 * than one day and hour, the client picks one before the button works.
 */
export function QuoteCard({
  quote,
  direct,
  shadow = false,
  picked,
  onPick,
  onAccept,
  onReject,
  accepting,
  actionsDisabled,
}: QuoteCardProps) {
  const [refusing, setRefusing] = useState(false);
  const { professional: p } = quote;
  const deleted = isDeleted(p.user);
  const active = isActiveQuote(quote);
  const canAnswer = active && quote.status === 'SENT';
  const starts = openStarts(quote);
  const several = starts.length > 1;
  // The one picked may have been booked by someone else meanwhile.
  const start = several ? starts.find((s) => s === picked) : starts[0];
  const rating = p.metrics?.averageRating != null ? { average: p.metrics.averageRating, count: p.metrics.ratingCount } : null;

  return (
    <Sticker shadow={shadow} style={{ opacity: active ? 1 : 0.6 }} contentStyle={{ padding: spacing.lg, gap: 14 }}>
      <PersonRow
        name={personName(p.user, 'Profissional')}
        photoUrl={p.user.photoUrl}
        deleted={deleted}
        verified={!!p.verifiedAt}
        rating={rating}
        value={formatBRL(quote.amountCents)}
        onPress={deleted ? undefined : () => router.push(`/professionals/${p.userId}`)}
      />
      <KeptBadge percent={p.keptPercent} plain />
      {quote.message && <AppText>“{quote.message}”</AppText>}

      <View style={{ height: 2, marginHorizontal: -spacing.lg, backgroundColor: colors.gridLine }} />

      {active ? (
        several ? (
          <StartOptions starts={starts} picked={start} onPick={canAnswer && onAccept ? onPick : undefined} disabled={actionsDisabled} />
        ) : (
          starts[0] && <QuoteDay start={starts[0]} />
        )
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <CalendarClock size={17} color={colors.muted} strokeWidth={2.5} />
          <AppText variant="small" style={{ flex: 1, fontWeight: '700' }}>
            {formatStarts(quote.starts)}
          </AppText>
        </View>
      )}
      {canAnswer && !direct && onAccept && (
        <Button
          label={!start ? 'Escolha um horário' : several ? `Escolher ${formatSchedule(start)}` : 'Escolher'}
          variant="secondary"
          flat
          compact
          onPress={() => start && onAccept(start)}
          loading={accepting}
          disabled={!start || actionsDisabled}
        />
      )}
      {canAnswer && direct && onAccept && onReject && (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label="Recusar"
            variant="outline"
            flat
            compact
            style={{ flexGrow: 1 }}
            onPress={() => setRefusing(true)}
            disabled={actionsDisabled}
          />
          <Button
            label="Aceitar"
            variant="secondary"
            flat
            compact
            style={{ flexGrow: 2 }}
            onPress={() => start && onAccept(start)}
            loading={accepting}
            disabled={!start || actionsDisabled}
          />
        </View>
      )}

      {quote.status === 'ACCEPTED' && active && <Badge label="Orçamento aceito" color={colors.category.mint} />}
      {quote.status === 'REJECTED' && <Badge label="Você recusou" color={colors.purpleSoft} />}
      {quote.status === 'WITHDRAWN' && <Badge label="O profissional retirou" color={colors.purpleSoft} />}
      {serviceFell(quote) && quote.booking && <Badge {...bookingStatusStyle[quote.booking.status]} />}
      {quote.status === 'PAUSED' && <Badge label="Pausado: profissional com agenda cheia" color={colors.category.coral} />}
      {ranOut(quote) && onAccept && (
        <AppText variant="small" style={{ fontWeight: '700' }}>
          Os horários deste orçamento não estão mais livres. Avisamos o profissional para mandar novos.
        </AppText>
      )}

      <ConfirmModal
        visible={refusing}
        title={`Recusar o orçamento${firstName(p.user.name) && !deleted ? ` de ${firstName(p.user.name)}` : ''}?`}
        message="Depois você pode reabrir o pedido para todos os profissionais."
        confirmLabel="Recusar"
        cancelLabel="Voltar"
        onCancel={() => setRefusing(false)}
        onConfirm={() => {
          setRefusing(false);
          onReject?.();
        }}
      />
    </Sticker>
  );
}
