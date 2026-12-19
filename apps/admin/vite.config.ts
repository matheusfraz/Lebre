import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Origin (scheme + host + port) of a URL from .env, or nothing when it is not set. */
const originOf = (value: string | undefined) => {
  try {
    return value ? new URL(value).origin : '';
  } catch {
    return '';
  }
};

/**
 * Content Security Policy in the page itself: the browser only runs this site's own scripts, and only talks to
 * the Lebre API and Supabase (sign-in and the short-lived document links). Nothing from other sites.
 */
function contentSecurityPolicy(env: Record<string, string>): Plugin {
  const api = originOf(env.VITE_API_URL);
  const supabase = originOf(env.VITE_SUPABASE_URL);
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase}`,
    `connect-src 'self' ${api} ${supabase}`,
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'lebre-admin-csp',
    // Only in the built site: Vite's dev server injects inline scripts of its own.
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<!--csp-->', `<meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), contentSecurityPolicy(env)],
    server: { port: 5174, strictPort: true },
    preview: { port: 5174, strictPort: true },
    build: { sourcemap: false },
  };
});
