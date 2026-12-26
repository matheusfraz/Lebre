import { MAX_STARTS_PER_QUOTE } from '@lebre/shared';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, CalendarGrid, DayMark, SectionHeader, Sticker } from '@/components';
import { formatClock, formatDay, joinWords, sameDay, weekdayOf } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

/** Days to choose from when the client set no last day. */
const DAYS_AHEAD = 30;
const HOURS = Array.from({ length: 16 }, (_, i) => i + 6);

const at = (day: Date, hour: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour);
const isFree = (day: Date, hour: number) => at(day, hour).getTime() > Date.now();

/** The days that can be booked: from today (while it has an hour left) to the last day the client accepts. */
export function daysUntil(startBy: string | null): Date[] {
  const now = new Date();
  const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
  return days.filter((day) => isFree(day, HOURS[HOURS.length - 1]) && (!startBy || day.getTime() <= new Date(startBy).getTime()));
}

interface StartPickerProps {
  days: Date[];
  /** Soonest first. */
  value: Date[];
  onChange: (starts: Date[]) => void;
  /** When the professional already has a service. */
  booked: Date[];
}

/**
 * The days and hours a professional offers in a quote. The days come as in a calendar, with only the weeks that have a day
 * to choose, and the hours of the day being looked at below: tapping one adds it and tapping again takes it out, so none
 * comes twice. All of them are listed at the end.
 */
export function StartPicker({ days, value, onChange, booked }: StartPickerProps) {
  const [day, setDay] = useState<Date>();
  const months = [...new Set(days.map((d) => d.toLocaleDateString('pt-BR', { month: 'long' })))].join(' e ');

  const full = value.length >= MAX_STARTS_PER_QUOTE;
  const has = (list: Date[], start: Date) => list.some((s) => s.getTime() === start.getTime());
  const remove = (start: Date) => onChange(value.filter((s) => s.getTime() !== start.getTime()));
  const toggle = (start: Date) =>
    has(value, start) ? remove(start) : onChange([...value, start].sort((a, b) => a.getTime() - b.getTime()));
  const hours = day ? HOURS.filter((h) => isFree(day, h)).map((h) => at(day, h)) : [];
  const busy = hours.filter((start) => has(booked, start)).map((start) => formatClock(start.toISOString()));

  return (
    <>
      <Sticker shadow={false} contentStyle={{ padding: spacing.md, gap: spacing.md }}>
        <AppText variant="h3">{months.charAt(0).toUpperCase() + months.slice(1)}</AppText>
        <CalendarGrid days={days}>
          {(d) => {
            const count = value.filter((s) => sameDay(s, d)).length;
            const spoken = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
            return (
              <>
                <Choice
                  label={String(d.getDate())}
                  spoken={count ? `${spoken}, ${count} ${count === 1 ? 'horário marcado' : 'horários marcados'}` : spoken}
                  look={!!day && sameDay(d, day) ? 'on' : count ? 'some' : undefined}
                  onPress={() => setDay(d)}
                />
                {count > 0 && <DayMark>{count}</DayMark>}
              </>
            );
          }}
        </CalendarGrid>
        {day && (
          <>
            <View style={{ height: 2, backgroundColor: colors.gridLine }} />
            <AppText variant="h3">
              {weekdayOf(day.toISOString())}, {formatDay(day.toISOString())}, a que horas?
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 }}>
              {hours.map((start) => {
                const hour = start.getHours();
                const on = has(value, start);
                const taken = has(booked, start);
                return (
                  <View key={hour} style={{ width: '25%', paddingHorizontal: 2 }}>
                    <Choice
                      label={`${hour}h`}
                      spoken={taken ? `${hour} horas, você já tem um serviço` : `${hour} horas`}
                      look={on ? 'on' : taken ? 'taken' : undefined}
                      disabled={!on && (taken || full)}
                      onPress={() => toggle(start)}
                    />
                  </View>
                );
              })}
            </View>
            {busy.length > 0 && (
              <AppText variant="small" color={colors.muted}>
                {joinWords(busy)}: você já tem {busy.length === 1 ? 'um serviço nessa hora' : 'serviços nessas horas'}.
              </AppText>
            )}
            {full && (
              <AppText variant="small" color={colors.muted}>
                Você já marcou {MAX_STARTS_PER_QUOTE} horários. Para trocar, tire um deles.
              </AppText>
            )}
          </>
        )}
      </Sticker>
      {value.length > 0 && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <SectionHeader title="Seus horários" />
            </View>
            <AppText color={colors.muted}>
              {value.length} de {MAX_STARTS_PER_QUOTE}
            </AppText>
          </View>
          <Sticker shadow={false}>
            {value.map((start, i) => (
              <PickedStart key={start.getTime()} start={start.toISOString()} first={i === 0} onRemove={() => remove(start)} />
            ))}
          </Sticker>
        </>
      )}
    </>
  );
}

/** One of the days and hours picked, with an X to take it out. */
function PickedStart({ start, first, onRemove }: { start: string; first: boolean; onRemove: () => void }) {
  const day = `${weekdayOf(start)}, ${formatDay(start)}`;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: spacing.lg,
        borderTopWidth: first ? 0 : 2,
        borderColor: colors.gridLine,
      }}
    >
      <AppText style={{ flex: 1 }}>
        <AppText style={{ fontWeight: '800' }}>{day}</AppText> às {formatClock(start)}
      </AppText>
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={`Tirar ${day}, às ${formatClock(start)}`}
        style={({ pressed }) => ({ width: 48, height: 46, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
      >
        <X size={18} color={colors.ink} strokeWidth={2.75} />
      </Pressable>
    </View>
  );
}

interface ChoiceProps {
  label: string;
  spoken: string;
  /** Picked, a day with hours picked in it, or an hour with a service already booked. */
  look?: 'on' | 'some' | 'taken';
  disabled?: boolean;
  onPress: () => void;
}

const looks = {
  none: { backgroundColor: colors.lavender, borderColor: 'transparent', borderStyle: 'solid', color: colors.ink },
  on: { backgroundColor: colors.purple, borderColor: colors.ink, borderStyle: 'solid', color: colors.white },
  some: { backgroundColor: colors.purpleLight, borderColor: colors.purple, borderStyle: 'solid', color: colors.ink },
  taken: { backgroundColor: colors.white, borderColor: colors.purpleLight, borderStyle: 'dashed', color: colors.subtle },
} as const;

function Choice({ label, spoken, look, disabled, onPress }: ChoiceProps) {
  const { color, ...box } = looks[look ?? 'none'];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ selected: look === 'on', disabled }}
      style={({ pressed }) => ({
        height: 42,
        borderRadius: radius.sm,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled && look !== 'taken' ? 0.45 : 1,
        ...box,
        ...(pressed && !look && { backgroundColor: colors.purpleLight }),
      })}
    >
      <AppText
        color={color}
        maxFontSizeMultiplier={1.2}
        style={{ fontWeight: '700', textDecorationLine: look === 'taken' ? 'line-through' : 'none' }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}
