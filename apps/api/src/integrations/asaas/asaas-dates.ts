/** Asaas sends and expects dates as YYYY-MM-DD, in Brasília time. */

/** Asaas date to a Date at noon in Brasília (safe from time zone shifts). */
export const fromAsaasDate = (value?: string | null) => (value ? new Date(`${value}T12:00:00-03:00`) : null);

const brasiliaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

/**
 * Date to the Asaas YYYY-MM-DD format, as the calendar day in Brasília. A UTC date would be the next day
 * after 21:00 in Brasília, and a charge meant for today would move to tomorrow.
 */
export const toAsaasDate = (date: Date) => brasiliaDate.format(date);

/** Midnight in Brasília at the start of a date's day. */
export const startOfBrasiliaDay = (date: Date) => new Date(`${toAsaasDate(date)}T00:00:00-03:00`);
