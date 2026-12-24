import type * as GoogleSignInModule from '@react-native-google-signin/google-signin';
import { requireOptionalNativeModule } from 'expo';
import * as AppleAuthentication from 'expo-apple-authentication';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import type * as CryptoModule from 'expo-crypto';
import { Platform, TurboModuleRegistry } from 'react-native';
import { api } from '@/lib/api';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

type GoogleModule = typeof GoogleSignInModule;

/** Thrown when the person closes the Google or Apple sheet: the screen just stays as it was. */
export class SignInCancelled extends Error {}

/**
 * The Google module is native code that Expo Go does not have: loaded only in a development or store build,
 * and only when the client ids are set. Null means the Google button is hidden. The native module is looked
 * up first, because the library's JS throws as it loads where the native part is missing (Expo Go, a build
 * made before it was added), and Metro shows that as a crash even inside a try.
 */
let googleModule: GoogleModule | null | undefined;
function google(): GoogleModule | null {
  if (googleModule !== undefined) return googleModule;
  googleModule = null;
  if (!supabase || !env.googleWebClientId || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  if (Platform.OS === 'ios' && !env.googleIosClientId) return null;
  if (!TurboModuleRegistry.get('RNGoogleSignin')) return null;
  try {
    const mod = require('@react-native-google-signin/google-signin') as GoogleModule;
    mod.GoogleSignin.configure({ webClientId: env.googleWebClientId, iosClientId: env.googleIosClientId || undefined });
    googleModule = mod;
  } catch {
    // Not in this build (Expo Go or an old build): no Google button.
  }
  return googleModule;
}

export const googleAvailable = () => Platform.OS !== 'web' && !!google();

/** The nonce for Apple is hashed with expo-crypto, also native: same care as the Google module. */
function crypto(): typeof CryptoModule | null {
  if (!requireOptionalNativeModule('ExpoCrypto')) return null;
  return require('expo-crypto') as typeof CryptoModule;
}

/** Sign in with Apple exists only on iPhone (the App Store asks for it there, next to Google). */
export async function appleAvailable(): Promise<boolean> {
  if (!supabase || Platform.OS !== 'ios' || !crypto()) return false;
  return AppleAuthentication.isAvailableAsync().catch(() => false);
}

const FAILED = 'Não conseguimos entrar agora. Tente de novo ou use o código no e-mail.';

/**
 * Google's own sheet picks the account; its ID token opens the Supabase session. Google gives the name in the
 * token, and the API saves it on a new account. A Google e-mail that already has a Lebre account (made with
 * the e-mail code) enters that same account, because Supabase links the two by the confirmed e-mail.
 */
export async function signInWithGoogle(): Promise<void> {
  const mod = google();
  if (!mod || !supabase) throw new Error(FAILED);
  const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } = mod;
  let idToken: string | null;
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) throw new SignInCancelled();
    idToken = response.data.idToken;
  } catch (e) {
    if (e instanceof SignInCancelled) throw e;
    if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) throw new SignInCancelled();
    if (__DEV__) console.warn('Google sign-in failed:', e);
    throw new Error(FAILED, { cause: e });
  }
  if (!idToken) throw new Error(FAILED);
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
  if (error) {
    if (__DEV__) console.warn('Supabase refused the Google token:', error.message);
    throw new Error(FAILED, { cause: error });
  }
}

/**
 * Apple's sheet, then Supabase with Apple's ID token. The nonce goes hashed to Apple and raw to Supabase,
 * which checks they match. Then the API gets the one-time authorization code (to revoke the sign-in when the
 * account is deleted, an App Store rule) and the name, which Apple gives only on the very first sign-in.
 * The e-mail may be an Apple relay address, when the person chose to hide theirs.
 */
export async function signInWithApple(): Promise<void> {
  const Crypto = crypto();
  if (!supabase || !Crypto) throw new Error(FAILED);
  const rawNonce = Crypto.randomUUID() + Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new SignInCancelled();
    if (__DEV__) console.warn('Apple sign-in failed:', e);
    throw new Error(FAILED, { cause: e });
  }
  if (!credential.identityToken) throw new Error(FAILED);
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce: rawNonce });
  if (error) {
    if (__DEV__) console.warn('Supabase refused the Apple token:', error.message);
    throw new Error(FAILED, { cause: error });
  }
  if (credential.authorizationCode) {
    // Signed in already: if this fails, the person still enters; the next Apple sign-in sends a new code.
    await api('/auth/apple', {
      method: 'POST',
      body: {
        authorizationCode: credential.authorizationCode,
        givenName: credential.fullName?.givenName ?? null,
        familyName: credential.fullName?.familyName ?? null,
      },
    }).catch((e) => __DEV__ && console.warn('Could not send the Apple authorization code:', e));
  }
}

/**
 * After the account is deleted: takes the Lebre out of "Apps connected to your Google account". Only possible
 * where this phone still has the Google session; anywhere else nothing happens. Never throws.
 */
export async function revokeGoogle(): Promise<void> {
  const mod = google();
  if (!mod) return;
  try {
    if (!mod.GoogleSignin.hasPreviousSignIn()) return;
    await mod.GoogleSignin.signInSilently();
    await mod.GoogleSignin.revokeAccess();
  } catch (e) {
    if (__DEV__) console.warn('Could not revoke the Google access:', e);
  }
}

/** On sign out, the next Google sign-in asks which account again instead of reusing the last one. */
export async function signOutGoogle(): Promise<void> {
  const mod = google();
  if (mod?.GoogleSignin.hasPreviousSignIn()) await mod.GoogleSignin.signOut().catch(() => undefined);
}
