/** CPF rules of the professionals module: check digits and how the CPF is protected at rest. */

/** Context bound to the encrypted CPF of a user (see EncryptionService): a value copied to another row fails to decrypt. */
export const cpfContext = (userId: string) => `cpf:${userId}`;

/** Purpose of the CPF lookup hash (see EncryptionService.lookupHash). */
export const CPF_HASH_PURPOSE = 'cpf';

/** CPF check digits. */
export function isValidCpf(cpf: string): boolean {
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
