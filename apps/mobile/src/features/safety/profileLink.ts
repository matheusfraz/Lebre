import * as Linking from 'expo-linking';
import { env } from '@/lib/env';

/**
 * Link to someone's profile, for "Compartilhar perfil" and "Copiar link do perfil". It opens the same
 * screen in the app: `professionals/:id` for a professional, `users/:id` for someone who is only a client.
 * Until Lebre has a web domain (EXPO_PUBLIC_PROFILE_LINK_BASE) it uses the app scheme, lebre://…
 */
export function profileLink(kind: 'professional' | 'user', id: string): string {
  const path = kind === 'professional' ? `professionals/${id}` : `users/${id}`;
  return env.profileLinkBase ? `${env.profileLinkBase}/${path}` : Linking.createURL(path);
}
