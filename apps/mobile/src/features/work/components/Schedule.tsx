import { formatBRL, type BookingSummary } from '@lebre/shared';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, CalendarGrid, DayMark, FittedText, ListCard, OrderCardSize, SectionHeader, Sticker } from '@/components';
import { bookingStatusFor, daysUntilService, formatClock, formatDay, personFirstName, sameDay, weekdayOf } from '@/lib/format';
import { border, colors, radius, spacing } from '@/theme';
import { daysOf, firstDay, markOf, monthOf, monthRange, nextService, servicesOf } from '../schedule';

const countOf = (n: number) => `${n} ${n === 1 ? 'serviço' : 'serviços'}`;

/** "Agenda" of the professional: the next service, the month with the days that have one, and the services of the day picked. */
export function Schedule({ bookings }: { bookings: BookingSummary[] }) {
  // Until the professional picks a day or turns the month, it follows the services: a quote accepted meanwhile shows at once.
  const [picked, setPicked] = useState<Date>();
  const [turned, setTurned] = useState<Date>();
  const day = picked ?? firstDay(bookings);
  const month = turned ?? monthOf(day);

  const turnTo = (to: Date) => {
    setTurned(to);
    // The month opens on its first day with something to do, or with any service.
    const days = daysOf(to);
    const today = days.find((d) => sameDay(d, new Date()));
    const best = days.find((d) => markOf(servicesOf(bookings, d)) === 'open') ?? today;
    setPicked(best ?? days.find((d) => servicesOf(bookings, d).length) ?? days[0]);
  };

  return (
    <OrderCardSize>
      <NextServiceCard booking={nextService(bookings)} />
      <MonthCard bookings={bookings} month={month} day={day} onDay={setPicked} onMonth={turnTo} />
      <DayServices day={day} services={servicesOf(bookings, day)} />
    </OrderCardSize>
  );
}

const HARE = 150;

/** The service to get ready for, or where the services will come from while there is none. */
function NextServiceCard({ booking }: { booking?: BookingSummary }) {
  const start = booking?.scheduledStart;
  const left = booking && (booking.startedAt ? 'Em andamento' : daysUntilService(booking.scheduledStart));
  return (
    <Pressable
      onPress={() => router.push(`/bookings/${booking!.id}`)}
      disabled={!booking}
      accessibilityRole={booking ? 'button' : undefined}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Sticker color={colors.yellow} contentStyle={{ minHeight: 142, justifyContent: 'center' }}>
        <Image
          source={require('../../../../assets/images/hare-calendar.png')}
          accessible={false}
          style={{ position: 'absolute', right: -14, bottom: -4, width: HARE, height: HARE }}
          contentFit="contain"
        />
        <View style={{ paddingVertical: 14, paddingLeft: spacing.lg, paddingRight: 118, gap: 2 }}>
          <AppText variant="small" style={{ fontWeight: '700' }}>
            {booking?.startedAt ? 'Seu serviço de agora' : 'Seu próximo serviço'}
          </AppText>
          <AppText variant="h2">{start ? `${weekdayOf(start)}, às ${formatClock(start)}` : 'Nenhum marcado'}</AppText>
          <AppText variant="small">
            {booking
              ? `${booking.order.category.name} para ${personFirstName(booking.client, 'cliente do Lebre')}`
              : 'Ele aparece aqui quando um cliente escolher seu orçamento.'}
          </AppText>
          {left && (
            <View
              style={{
                alignSelf: 'flex-start',
                marginTop: 5,
                paddingHorizontal: 11,
                paddingVertical: 3,
                borderRadius: radius.pill,
                borderWidth: 2,
                borderColor: border.color,
                backgroundColor: colors.white,
              }}
            >
              <FittedText variant="small" style={{ fontWeight: '700' }}>
                {left}
              </FittedText>
            </View>
          )}
        </View>
      </Sticker>
    </Pressable>
  );
}

interface MonthCardProps {
  bookings: BookingSummary[];
  month: Date;
  day: Date;
  onDay: (day: Date) => void;
  onMonth: (month: Date) => void;
}

function MonthCard({ bookings, month, day, onDay, onMonth }: MonthCardProps) {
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
        {(d) => <DayCell day={d} services={servicesOf(bookings, d)} on={sameDay(d, day)} onPress={() => onDay(d)} />}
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

/** A day of the month: "!" on its corner while it has a service to do, a check once they are done. */
function DayCell({ day, services, on, onPress }: { day: Date; services: BookingSummary[]; on: boolean; onPress: () => void }) {
  const now = new Date();
  const today = sameDay(day, now);
  const past = day < now && !today;
  const mark = markOf(services);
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
      {mark === 'open' && <DayMark>!</DayMark>}
      {mark === 'done' && (
        <DayMark color={colors.successSoft}>
          <Check size={11} color={colors.ink} strokeWidth={4} />
        </DayMark>
      )}
    </>
  );
}

function DayServices({ day, services }: { day: Date; services: BookingSummary[] }) {
  const iso = day.toISOString();
  const today = sameDay(day, new Date());
  const past = day < new Date() && !today;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <SectionHeader title={`${today ? 'Hoje' : weekdayOf(iso)}, ${formatDay(iso)}`} />
        </View>
        {services.length > 0 && <AppText color={colors.muted}>{countOf(services.length)}</AppText>}
      </View>
      {services.length ? (
        <ListCard>
          {services.map((b) => (
            <ServiceRow key={b.id} booking={b} />
          ))}
        </ListCard>
      ) : (
        <Sticker shadow={false} contentStyle={{ padding: spacing.lg, gap: 2 }}>
          <AppText variant="h3">{past ? 'Nenhum serviço' : 'Dia livre'}</AppText>
          <AppText variant="small" color={colors.muted}>
            {past ? 'Você não teve serviços nesse dia.' : 'Nenhum serviço marcado para esse dia.'}
          </AppText>
        </Sticker>
      )}
    </>
  );
}

/** A service of the day: its hour, what it is, for whom and where. How it stands only shows once there is something new to say. */
function ServiceRow({ booking: b }: { booking: BookingSummary }) {
  const waiting = b.status === 'SCHEDULED' && !b.startedAt;
  const status = bookingStatusFor(b, false);
  return (
    <Pressable
      onPress={() => router.push(`/bookings/${b.id}`)}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: 14,
        paddingHorizontal: 14,
        backgroundColor: pressed ? colors.lavender : 'transparent',
      })}
    >
      <View
        style={{
          minWidth: 58,
          height: 46,
          paddingHorizontal: 6,
          borderRadius: 13,
          borderWidth: border.width,
          borderColor: border.color,
          backgroundColor: waiting ? colors.yellow : colors.lavender,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <FittedText variant="h3" maxFontSizeMultiplier={1.1}>
          {formatClock(b.scheduledStart)}
        </FittedText>
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="h3" numberOfLines={1} style={{ flex: 1 }}>
            {b.order.category.name}
          </AppText>
          <AppText variant="h3">{formatBRL(b.quote.amountCents)}</AppText>
        </View>
        <AppText variant="small" color={colors.muted} numberOfLines={1}>
          {b.order.description}
        </AppText>
        <AppText variant="small" numberOfLines={1} style={{ fontWeight: '700' }}>
          {personFirstName(b.client, 'Cliente do Lebre')}, {b.order.address.neighborhood}
        </AppText>
        {!waiting && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View
              style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.ink, backgroundColor: status.color }}
            />
            <AppText variant="small" numberOfLines={1} style={{ flex: 1 }}>
              {status.label}
            </AppText>
          </View>
        )}
      </View>
      <ChevronRight size={20} color={colors.ink} strokeWidth={2.5} />
    </Pressable>
  );
}
