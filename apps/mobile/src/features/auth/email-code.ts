import type { SupabaseClient } from '@supabase/supabase-js';

/** Digits of the codes sent by e-mail and by SMS. */
export const CODE_LENGTH = 6;

/**
 * How asking for the code went:
 * - `sent`: Supabase answered that the e-mail is on its way;
 * - `late`: no answer in time. The e-mail may have been sent all the same, so the person still gets to type the code;
 * - `recent`: one was sent less than a minute ago and still works, so Supabase did not send another.
 */
export type CodeRequest = 'sent' | 'late' | 'recent';

/** Supabase gives up on a slow e-mail server after 10 s; a phone that lost the answer would otherwise wait a whole minute. */
const ANSWER_WITHIN_MS = 12_000;
/** The server, or the network in front of it, ran out of time waiting. */
const TIMEOUT_STATUSES = [504, 522, 524];

/** "Entrar no Lebre" with an e-mail that has no account: no code is sent. */
export class AccountNotFound extends Error {
  constructor() {
    super('Não encontramos uma conta com esse e-mail. Confira se digitou certo ou cadastre-se.');
  }
}

/**
 * Asks Supabase to send the 6-digit code. Throws only when there is certainly no code to type. An e-mail without an
 * account gets one only with `create` ("Cadastrar"); otherwise `AccountNotFound`.
 */
export async function requestEmailCode(supabase: SupabaseClient, email: string, create: boolean): Promise<CodeRequest> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), ANSWER_WITHIN_MS);
  });
  const answer = await Promise.race([supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: create } }), late]);
  clearTimeout(timer);
  if (answer === 'late') return 'late';
  const { error } = answer;
  if (!error) return 'sent';

  // The answer to `shouldCreateUser: false` for an e-mail Supabase does not know ("Signups not allowed for otp").
  if (!create && error.code === 'otp_disabled') throw new AccountNotFound();
  if (__DEV__) console.warn('Supabase did not send the code:', error.status, error.code, error.message);
  if (error.status && TIMEOUT_STATUSES.includes(error.status)) return 'late';
  // Two limits share this answer: the minute between two codes ("...after 45 seconds") and the total per hour.
  if (error.status === 429 && /after \d+ second/.test(error.message)) return 'recent';
  if (error.status === 429) throw new Error('Muitos códigos pedidos agora. Tente de novo mais tarde.');
  if (error.status === 0) throw new Error('Não deu para conectar. Confira a internet e tente de novo.');
  throw new Error('Não conseguimos enviar o código. Confira o e-mail.');
}
