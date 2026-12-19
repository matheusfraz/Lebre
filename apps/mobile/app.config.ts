import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json plus what depends on the environment: Google sign-in on iPhone needs the iOS client id reversed
 * as a URL scheme (`com.googleusercontent.apps.…`), set as GOOGLE_IOS_URL_SCHEME in apps/mobile/.env or in EAS.
 * Without it the Google plugin is left out (its other mode wants Firebase files) and iPhone has no Google button.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosUrlScheme = process.env.GOOGLE_IOS_URL_SCHEME;
  return {
    ...config,
    name: config.name ?? 'Lebre',
    slug: config.slug ?? 'lebre',
    plugins: [
      ...(config.plugins ?? []),
      ...(iosUrlScheme ? [['@react-native-google-signin/google-signin', { iosUrlScheme }] as [string, unknown]] : []),
    ],
  };
};
