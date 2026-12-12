/** Card rules checked before anything is sent to Asaas. Card data is only checked here, never kept. */

/** Card number check digit (Luhn): catches a mistyped number before the bank sees it. */
export function isValidCardNumber(number: string): boolean {
  if (!/^\d{13,19}$/.test(number)) return false;
  let sum = 0;
  for (let i = 0; i < number.length; i++) {
    let digit = Number(number[number.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

const brasiliaMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' });

/** Year and month of a date in Brasília. */
function yearMonth(date: Date): number {
  const [year, month] = brasiliaMonth.format(date).split('-').map(Number);
  return year * 12 + month;
}

/** A card works until the last day of its expiry month: true if that is before the month of `date`. */
export function expiresBefore(expiryMonth: number, expiryYear: number, date: Date): boolean {
  return expiryYear * 12 + expiryMonth < yearMonth(date);
}

/** Saved addresses are "Street, number" (see UsersService.createAddress): the number for the card holder data. */
export function addressNumberOf(text: string): string {
  const number = text.split(',').pop()?.trim();
  return number && number !== text.trim() ? number.slice(0, 10) : 'S/N';
}
