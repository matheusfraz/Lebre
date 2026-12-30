import { formatBRL, type BookingSummary } from '@lebre/shared';
import { router } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, CalendarGrid, DayMark, FittedText, ListCard, ListRow, SectionHeader, Sticker } from '@/components';
import { bookingStatusFor, formatClock, formatDay, personFirstName, personName, sameDay, weekdayOf } from '@/lib/format';
import { border, colors, radius, spacing } from '@/theme';
import { daysOf, firstDay, markOf, monthOf, monthRange, nextService, servicesOf, type Side } from '../schedule';
import { NextService } from './NextService';

const countOf = (n: number) => `${n} ${n === 1 ? 'serviço' : 'serviços'}`;

/** What only has to stand out is yellow in "Trabalho" and purple in "Pedidos", like the top of each page. */
export const accents = {
  professional: { color: colors.yellow, onColor: colors.ink },
  client: { color: colors.purple, onColor: colors.white },
} as const;

interface ScheduleProps {
  bookings: BookingSummary[];
  side: Side;
}

/**
 * The booked services of one side, "Agenda" in "Trabalho" and "Agendados" in "Pedidos": the next one, the month with the
 * days that have one, and the services of the day picked.
 */
export function Schedule({ bookings, side }: ScheduleProps) {
  // Until the professional picks a day or turns the month, it follows the services: a quote accepted meanwhile shows at once.
  const [picked, setPicked] = useState<Date>();
  const [turned, setTurned] = useState<Date>();
  const day = picked ?? firstDay(bookings, side);
  const month = turned ?? monthOf(day);

  const turnTo = (to: Date) => {
    setTurned(to);
    // The month opens on its first day with something to do, or with any service.
    const days = daysOf(to);
    const today = days.find((d) => sameDay(d, new Date()));
    const best = days.find((d) => markOf(servicesOf(bookings, d), side) === 'open') ?? today;
    setPicked(best ?? days.find((d) => servicesOf(bookings, d).length) ?? days[0]);
  };

  const next = nextService(bookings, side);
  const services = servicesOf(bookings, day);
  // Until a day is tapped, the service of the card on top is not repeated under the month.
  const listed = picked ? services : services.filter((b) => b.id !== next?.id);

  return (
    <>
      <NextService booking={next} side={side} accent={accents[side]} />
      <MonthCard bookings={bookings} side={side} month={month} day={day} onDay={setPicked} onMonth={turnTo} />
      {(picked || listed.length > 0) && <DayServices day={day} services={listed} side={side} also={!picked} />}
    </>
  );
}

interface MonthCardProps extends ScheduleProps {
  month: Date;
  day: Date;
  onDay: (day: Date) => void;
  onMonth: (month: Date) => void;
}

function MonthCard({ bookings, side, month, day, onDay, onMonth }: MonthCardProps) {
  const { first, last } = monthRange(bookings);
  const name = month.toLocaleDateString('pt-BR', { month: 'long' });
  const year = month.getFullYear();
  return (
    <Sticker shadow={false} contentStyle={{ padding: spacing.md, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <MonthArrow icon={ChevronLeft} label="Mês anterior" disabled={month <= first} onPress={() => onMonth(monthOf(month, -1))} />
        <View style={{ flex: 1 }}>
          <AppText variant="h2" center>
            {name.charAt(0).toUpperCase() + name.slice(1)}
            {year !== new Date().getFullYear() && ` de ${year}`}
          </AppText>
        </View>
        <MonthArrow icon={ChevronRight} label="Próximo mês" disabled={month >= last} onPress={() => onMonth(monthOf(month, 1))} />
      </View>
      <CalendarGrid days={daysOf(month)}>
        {(d) => <DayCell day={d} services={servicesOf(bookings, d)} side={side} on={sameDay(d, day)} onPress={() => onDay(d)} />}
      </CalendarGrid>
    </Sticker>
  );
}

interface MonthArrowProps {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onPress: () => void;
}

function MonthArrow({ icon: Icon, label, disabled, onPress }: MonthArrowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 42,
        height: 38,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.purpleLight : colors.lavender,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon size={20} color={colors.ink} strokeWidth={2.75} />
    </Pressable>
  );
}

interface DayServicesProps {
  day: Date;
  services: BookingSummary[];
  side: Side;
  /** One more of that day is already in the card on top. */
  also?: boolean;
}

/** A day of the month: "!" on its corner while it has a service to do, a check once they are done. */
function DayCell({ day, services, side, on, onPress }: DayServicesProps & { on: boolean; onPress: () => void }) {
  const now = new Date();
  const today = sameDay(day, now);
  const past = day < now && !today;
  const mark = markOf(services, side);
  const look = on
    ? { backgroundColor: colors.purple, borderColor: border.color }
    : mark === 'open'
      ? { backgroundColor: colors.purpleSoft, borderColor: border.color }
      : today
        ? { backgroundColor: colors.white, borderColor: border.color }
        : {
            backgroundColor: mark === 'done' ? colors.successFaint : past ? 'transparent' : colors.lavender,
            borderColor: 'transparent',
          };
  const spoken = [
    day.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }),
    today && 'hoje',
    services.length > 0 && countOf(services.length),
    mark === 'done' && 'feito',
  ];

  return (
    <>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={spoken.filter(Boolean).join(', ')}
        accessibilityState={{ selected: on }}
        style={({ pressed }) => ({
          height: 42,
          borderRadius: radius.sm,
          borderWidth: 2,
          alignItems: 'center',
          justifyContent: 'center',
          ...look,
          ...(pressed && !on && { backgroundColor: colors.purpleLight }),
        })}
      >
        <AppText
          color={on ? colors.white : past && !mark ? colors.subtle : colors.ink}
          maxFontSizeMultiplier={1.2}
          style={{ fontWeight: '700' }}
        >
          {day.getDate()}
        </AppText>
      </Pressable>
      {mark === 'open' && <DayMark {...accents[side]}>!</DayMark>}
      {mark === 'done' && (
        <DayMark color={colors.successSoft}>
          <Check size={11} color={colors.ink} strokeWidth={4} />
        </DayMark>
      )}
    </>
  );
}

function DayServices({ day, services, side, also }: DayServicesProps) {
  const iso = day.toISOString();
  const today = sameDay(day, new Date());
  const past = day < new Date() && !today;
  return (
    <>
      <SectionHeader
        title={also ? 'No mesmo dia' : `${today ? 'Hoje' : weekdayOf(iso)}, ${formatDay(iso)}`}
        count={services.length > 0 && !also ? countOf(services.length) : undefined}
      />
      {services.length ? (
        <ListCard>
          {services.map((b) => (
            <ServiceRow key={b.id} booking={b} side={side} />
          ))}
        </ListCard>
      ) : (
        <Sticker shadow={false} contentStyle={{ padding: spacing.lg, gap: 2 }}>
          <AppText variant="h3">{past || side === 'client' ? 'Nenhum serviço' : 'Dia livre'}</AppText>
          <AppText variant="small" color={colors.muted}>
            {past ? 'Você não teve serviços nesse dia.' : 'Nenhum serviço marcado para esse dia.'}
          </AppText>
        </Sticker>
      )}
    </>
  );
}

/** A service of the day: its hour, what it is, who comes, or for whom and where. How it stands only shows once there is something new to say. */
function ServiceRow({ booking: b, side }: { booking: BookingSummary; side: Side }) {
  const waiting = b.status === 'SCHEDULED' && !b.startedAt;
  return (
    <ListRow
      left={<HourBox start={b.scheduledStart} accent={waiting ? accents[side] : undefined} />}
      title={b.order.category.name}
      value={formatBRL(b.quote.amountCents)}
      detail={b.order.description}
      note={
        side === 'client'
          ? `Com ${personName(b.professional.user, 'profissional do Lebre')}`
          : `${personFirstName(b.client, 'Cliente do Lebre')}, ${b.order.address.neighborhood}`
      }
      status={waiting ? undefined : bookingStatusFor(b, side === 'client')}
      onPress={() => router.push(`/bookings/${b.id}`)}
    />
  );
}

/** In the color of the page while the service is still to come. */
function HourBox({ start, accent }: { start: string; accent?: (typeof accents)[Side] }) {
  return (
    <View
      style={{
        minWidth: 58,
        height: 46,
        paddingHorizontal: 6,
        borderRadius: 13,
        borderWidth: border.width,
        borderColor: border.color,
        backgroundColor: accent?.color ?? colors.lavender,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <FittedText variant="h3" color={accent?.onColor} maxFontSizeMultiplier={1.1}>
        {formatClock(start)}
      </FittedText>
    </View>
  );
}
