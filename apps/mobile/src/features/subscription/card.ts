/**
 * Card form helpers. They only format and check what is typed; the card goes once to the API in the
 * request that registers it and is never saved on the phone.
 */

export type CardBrand = 'visa' | 'mastercard' | 'elo' | 'amex' | 'hipercard' | null;

const ELO_PREFIXES =
  /^(4011(78|79)|43(1274|8935)|45(1416|7393|763(1|2))|50(4175|6699|67[0-7][0-9]|9[0-9]{3})|627780|63(6297|6368)|650(0(3[1-9]|[4-9][0-9])|4([0-8][0-9]|9[0-9])|5([0-2][0-9]|3[0-8])|9([2-6][0-9]|7[0-8]))|6516(5[2-9]|[6-7][0-9])|6550([0-5][0-9]))/;

/** Brand from the first digits, to show the logo while typing. Asaas tells the real one on registration. */
export function cardBrand(digits: string): CardBrand {
  if (ELO_PREFIXES.test(digits)) return 'elo';
  if (/^(606282|3841)/.test(digits)) return 'hipercard';
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^4/.test(digits)) return 'visa';
  if (/^(5[1-5]|2(2[2-9]|[3-6]|7[01]|720))/.test(digits)) return 'mastercard';
  return null;
}

export const BRAND_LABEL: Record<Exclude<CardBrand, null>, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  elo: 'Elo',
  amex: 'Amex',
  hipercard: 'Hipercard',
};

/** "5263837253278275" → "5263 8372 5327 8275" (Amex: 4-6-5). */
export function formatCardNumber(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 19);
  if (cardBrand(digits) === 'amex') {
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(' ');
  }
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Check digit (Luhn): catches most typos before anything is sent. */
export function isValidCardNumber(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** "0830" → "08/30". */
export function formatExpiry(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

/** "08/30" → { month: 8, year: 2030 }, or null if it is not a real month. */
export function parseExpiry(value: string): { month: number; year: number } | null {
  const match = /^(\d{2})\/(\d{2})$/.exec(value);
  if (!match) return null;
  const month = Number(match[1]);
  if (month < 1 || month > 12) return null;
  return { month, year: 2000 + Number(match[2]) };
}

/** True if a card valid through month/year no longer works in the month of `date` (Brasília time is close enough here: the API checks again). */
export function expiresBefore(expiry: { month: number; year: number }, date: Date): boolean {
  return expiry.year * 12 + expiry.month < date.getFullYear() * 12 + date.getMonth() + 1;
}

/** "52998224725" → "529.982.247-25". */
export function formatCpf(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

/** CPF check digits. */
export function isValidCpf(input: string): boolean {
  const cpf = input.replace(/\D/g, '');
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (length: number) => {
    const sum = cpf
      .slice(0, length)
      .split('')
      .reduce((acc, d, i) => acc + Number(d) * (length + 1 - i), 0);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}
