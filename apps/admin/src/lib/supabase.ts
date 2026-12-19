import { createClient } from '@supabase/supabase-js';
import { env } from './env';

/**
 * Supabase only signs in (e-mail code, then the authenticator app code). The session lives in sessionStorage:
 * it ends when the tab is closed, and is never shared with other tabs or kept on the computer.
 */
export const supabase = createClient(env.supabaseUrl || 'http://invalid.local', env.supabaseAnonKey || 'missing', {
  auth: {
    storage: window.sessionStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
