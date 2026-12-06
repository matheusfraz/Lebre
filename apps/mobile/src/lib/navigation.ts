import { router } from 'expo-router';

/** Back to the previous screen, or home when the screen was opened by a link. */
export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
}
