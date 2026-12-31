/**
 * What the person chose in "Cadastrar": client or professional. Kept here, not in the route params, while they sign in
 * and go through the sign-up: when the e-mail code is accepted, the welcome, sign-in and code screens become protected
 * and Expo Router sends the app to the index route on its own, without the params.
 * Lives as long as the app is open: whoever closes it halfway through the sign-up is asked again. Null for who tapped
 * "Entrar no Lebre"; if the account turns out to be new, the index route asks then.
 */
export type SignUpType = 'client' | 'professional';

let chosen: SignUpType | null = null;

export const signUpType = {
  get: () => chosen,
  set: (type: SignUpType) => {
    chosen = type;
  },
  clear: () => {
    chosen = null;
  },
};
