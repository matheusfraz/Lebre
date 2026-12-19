/** Public configuration, inlined by Vite at build time (see .env.example). */
export const env = {
  apiUrl: (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, ''),
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
};

export const envMissing = !env.apiUrl || !env.supabaseUrl || !env.supabaseAnonKey;
