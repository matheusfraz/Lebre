import { formatBRL, type Quote } from '@lebre/shared';
import { router } from 'expo-router';
import { CalendarClock } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Badge, Button, ConfirmModal, PersonRow, Sticker } from '@/components';
import { bookingStatusStyle, firstName, formatSchedule, isDeleted, personName, serviceFell } from '@/lib/format';
import { colors, spacing } from '@/theme';

interface QuoteCardProps {
  quote: Quote;
  /** The answer to a direct order: a yes or no to one person, instead of a choice among several. */
  direct?: boolean;
  shadow?: boolean;
  onAccept?: () => void;
  onReject?: () => void;
  accepting?: boolean;
  actionsDisabled?: boolean;
}

/** Still in the running: not refused, withdrawn, with a time that passed or whose service did not happen. */
export const isActiveQuote = (q: Quote) => ['SENT', 'PAUSED', 'ACCEPTED'].includes(q.status) && !serviceFell(q) && !hasPassed(q);

/** Marked by the API every minute; checked here too, on a screen left open. */
const hasPassed = (q: Quote) => q.status === 'EXPIRED' || (q.status === 'SENT' && new Date(q.proposedStartDate).getTime() <= Date.now());

/** A quote as the client sees it: who sent it, the price, the message and the day, with the buttons to answer it. */
export function QuoteCard({ quote, direct, shadow = false, onAccept, onReject, accepting, actionsDisabled }: QuoteCardProps) {
  const [refusing, setRefusing] = useState(false);
  const { professional: p } = quote;
  const deleted = isDeleted(p.user);
  const passed = hasPassed(quote);
  const active = isActiveQuote(quote);
  const canAnswer = active && quote.status === 'SENT';
  const rating = p.metrics?.averageRating != null ? { average: p.metrics.averageRating, count: p.metrics.ratingCount } : null;

  const day = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexGrow: 1 }}>
      <CalendarClock size={17} color={colors.muted} strokeWidth={2.5} />
      <AppText variant="small" style={{ fontWeight: '700' }}>
        {formatSchedule(quote.proposedStartDate)}
      </AppText>
    </View>
  );

  return (
    <Sticker shadow={shadow} style={{ opacity: active ? 1 : 0.6 }} contentStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <PersonRow
        name={personName(p.user, 'Profissional')}
        photoUrl={p.user.photoUrl}
        deleted={deleted}
        verified={!!p.verifiedAt}
        rating={rating}
        value={formatBRL(quote.amountCents)}
        onPress={deleted ? undefined : () => router.push(`/professionals/${p.userId}`)}
      />
      {quote.message && <AppText>“{quote.message}”</AppText>}

      {canAnswer && !direct ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
          {day}
          <View style={{ flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
            {onReject && <Button label="Recusar" variant="danger" compact onPress={() => setRefusing(true)} disabled={actionsDisabled} />}
            {onAccept && (
              <Button label="Escolher" variant="secondary" flat compact onPress={onAccept} loading={accepting} disabled={actionsDisabled} />
            )}
          </View>
        </View>
      ) : (
        day
      )}
      {canAnswer && direct && onAccept && onReject && (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label="Recusar"
            variant="destructive"
            flat
            compact
            style={{ flexGrow: 1 }}
            onPress={() => setRefusing(true)}
            disabled={actionsDisabled}
          />
          <Button
            label="Aceitar"
            variant="accept"
            flat
            compact
            style={{ flexGrow: 2 }}
            onPress={onAccept}
            loading={accepting}
            disabled={actionsDisabled}
          />
        </View>
      )}

      {quote.status === 'ACCEPTED' && active && <Badge label="Orçamento aceito" color={colors.category.mint} />}
      {quote.status === 'REJECTED' && <Badge label="Você recusou" color={colors.purpleSoft} />}
      {quote.status === 'WITHDRAWN' && <Badge label="O profissional retirou" color={colors.purpleSoft} />}
      {serviceFell(quote) && quote.booking && <Badge {...bookingStatusStyle[quote.booking.status]} />}
      {quote.status === 'PAUSED' && <Badge label="Pausado: profissional com agenda cheia" color={colors.category.coral} />}
      {passed && onAccept && (
        <AppText variant="small" style={{ fontWeight: '700' }}>
          Esse horário já passou. Avisamos o profissional para mandar um novo.
        </AppText>
      )}

      <ConfirmModal
        visible={refusing}
        title={`Recusar o orçamento${firstName(p.user.name) && !deleted ? ` de ${firstName(p.user.name)}` : ''}?`}
        message={
          direct
            ? 'Depois você pode abrir o pedido para todos os profissionais.'
            : 'O lugar fica livre para outro profissional mandar o dele.'
        }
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
