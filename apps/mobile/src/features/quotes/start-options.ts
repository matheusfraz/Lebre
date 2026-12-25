/** Start times a professional picks in one tap for an urgent order. */
export interface StartOption {
  label: string;
  date: Date;
}

const HOUR = 3_600_000;
const PERIODS = [
  { today: 'Hoje de manhã (8h)', tomorrow: 'Amanhã de manhã (8h)', hour: 8 },
  { today: 'Hoje à tarde (14h)', tomorrow: 'Amanhã à tarde (14h)', hour: 14 },
  { today: 'Hoje à noite (18h)', tomorrow: 'Amanhã à noite (18h)', hour: 18 },
];

/**
 * The starts that still fit before the limit of an urgent order: in a few hours, or in a period of today or tomorrow.
 * With less than an hour left there is one option, the limit itself, so the order can always be answered.
 */
export function urgentStartOptions(until: string, now = Date.now()): StartOption[] {
  const limit = new Date(until).getTime();
  const soon = [1, 2, 4].map((h) => ({ label: `Em ${h} ${h === 1 ? 'hora' : 'horas'}`, date: new Date(now + h * HOUR) }));
  const periods = [0, 1].flatMap((offset) =>
    PERIODS.map((p) => {
      const date = new Date(now);
      date.setDate(date.getDate() + offset);
      date.setHours(p.hour, 0, 0, 0);
      return { label: offset === 0 ? p.today : p.tomorrow, date };
    }),
  );
  const options = [...soon, ...periods.filter((p) => p.date.getTime() > now + 4 * HOUR)].filter((o) => o.date.getTime() <= limit);
  return options.length ? options : [{ label: 'Agora mesmo', date: new Date(limit) }];
}
