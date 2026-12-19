/** Public configuration (EXPO_PUBLIC_* variables are inlined at build time). */
export const env = {
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  /**
   * Demo mode runs the whole app on local sample data, with no API or Supabase.
   * On by default while Supabase is not configured.
   */
  demo: process.env.EXPO_PUBLIC_DEMO_MODE === 'true' || !process.env.EXPO_PUBLIC_SUPABASE_URL,
  /**
   * Web address that shared profile links start with (e.g. https://lebre.com.br), once Lebre has a domain
   * that opens the app (universal links / app links). Without it, links use the app scheme (lebre://),
   * which opens only where the app is installed and WhatsApp does not show as a link.
   */
  /**
   * Google sign-in: the OAuth client ids from Google Cloud. The web one is also set in Supabase (Auth > Google)
   * and is the audience of the token; the iOS one only on iPhone. Empty: the Google button is hidden.
   */
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
  profileLinkBase: (process.env.EXPO_PUBLIC_PROFILE_LINK_BASE ?? '').replace(/\/$/, '') || null,
} as const;
