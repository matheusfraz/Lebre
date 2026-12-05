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
} as const;
