import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { router, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BannedScreen } from '@/features/account/screens/BannedScreen';
import { SessionProvider, useSession } from '@/features/auth/session';
import { ApiError } from '@/lib/api';
import { queryClient } from '@/lib/query';
import { colors, fontFamily } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const PUBLIC_ROUTES = new Set<string>(['welcome', 'sign-up', 'sign-in', 'verify', 'legal']);

function RootStack() {
  const { status, me, meError } = useSession();
  // Without the title typeface (a file that failed to load) the app opens anyway, with the phone's font.
  const [fontsLoaded, fontsFailed] = useFonts({
    [fontFamily.bold]: require('../../assets/fonts/BricolageGrotesque-Bold.ttf'),
    [fontFamily.black]: require('../../assets/fonts/BricolageGrotesque-ExtraBold.ttf'),
  });
  const ready = status !== 'loading' && (fontsLoaded || !!fontsFailed);
  const signedIn = status === 'signedIn';
  // Terms or privacy policy not accepted in their current version: only that screen. For a new account it is
  // the step right after the e-mail code; for an existing one it shows after a new version.
  const needsTerms = signedIn && !!me && !!me.pendingConsents?.length;
  // Then a new account fills in name, phone and address before anything else.
  // While `me` is still loading, the app screens stay available and the index route waits for it.
  const signingUp = signedIn && !!me && !me.onboarded && !needsTerms;

  const segments = useSegments();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Deep links into private screens while signed out go to the welcome screen.
  useEffect(() => {
    if (status === 'signedOut' && segments[0] && !PUBLIC_ROUTES.has(segments[0])) router.replace('/welcome');
  }, [status, segments]);

  if (!ready) return null;
  // Banned by the admin: nothing else of the app opens.
  if (signedIn && meError instanceof ApiError && meError.ban) return <BannedScreen {...meError.ban} />;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.lavender }, animation: 'slide_from_right' }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="verify" />
      </Stack.Protected>
      <Stack.Protected guard={signingUp}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={needsTerms}>
        <Stack.Screen name="terms-update" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      {/* Client or professional: before signing in, or after it when the account turns out to be new. */}
      <Stack.Screen name="sign-up" />
      {/* The texts open from the acceptance box, signed in or out. */}
      <Stack.Screen name="legal/[document]" />
      {/* The first address is part of the sign-up; later ones come from the address picker. */}
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="addresses/new" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !signingUp && !needsTerms}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="orders/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="orders/[id]" />
        <Stack.Screen name="professionals/index" />
        <Stack.Screen name="professionals/[id]" />
        <Stack.Screen name="users/[id]" />
        <Stack.Screen name="bookings/[id]" />
        <Stack.Screen name="chats/[id]" />
        <Stack.Screen name="reviews/[bookingId]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="addresses/pick" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="pro/become" />
        <Stack.Screen name="pro/free" options={{ gestureEnabled: false }} />
        <Stack.Screen name="pro/verification" />
        <Stack.Screen name="pro/quote/[orderId]" />
        <Stack.Screen name="pro/subscription" />
        <Stack.Screen name="pro/payment" options={{ gestureEnabled: false }} />
        <Stack.Screen name="pro/pix" />
        <Stack.Screen name="pro/categories" />
        <Stack.Screen name="pro/phone" />
        <Stack.Screen name="pro/work-photos/index" />
        <Stack.Screen name="pro/work-photos/[id]" />
        <Stack.Screen name="profile/edit" />
        <Stack.Screen name="profile/delete" />
        <Stack.Screen name="profile/blocked" />
        <Stack.Screen name="profile/reports/index" />
        <Stack.Screen name="profile/reports/[id]" />
        <Stack.Screen name="profile/feedback" />
        <Stack.Screen name="report/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <StatusBar style="dark" />
          <RootStack />
        </SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
