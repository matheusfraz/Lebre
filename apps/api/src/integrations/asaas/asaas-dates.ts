/** Asaas sends and expects dates as YYYY-MM-DD. */

/** Asaas date to a Date at noon in Brasília (safe from time zone shifts). */
export const fromAsaasDate = (value?: string | null) => (value ? new Date(`${value}T12:00:00-03:00`) : null);

/** Date to the Asaas YYYY-MM-DD format. */
export const toAsaasDate = (date: Date) => date.toISOString().slice(0, 10);
