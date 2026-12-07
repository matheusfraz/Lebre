import { QueryClientProvider } from '@tanstack/react-query';
import { router, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '@/features/auth/session';
import { queryClient } from '@/lib/query';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const PUBLIC_ROUTES = new Set<string>(['welcome', 'sign-in', 'verify']);

function RootStack() {
  const { status } = useSession();
  const signedIn = status === 'signedIn';

  const segments = useSegments();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => {});
  }, [status]);

  // Deep links into private screens while signed out go to the welcome screen.
  useEffect(() => {
    if (status === 'signedOut' && segments[0] && !PUBLIC_ROUTES.has(segments[0])) router.replace('/welcome');
  }, [status, segments]);

  if (status === 'loading') return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.lavender }, animation: 'slide_from_right' }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="verify" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="orders/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="orders/[id]" />
        <Stack.Screen name="professionals/index" />
        <Stack.Screen name="professionals/[id]" />
        <Stack.Screen name="bookings/[id]" />
        <Stack.Screen name="chats/[id]" />
        <Stack.Screen name="reviews/[bookingId]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="addresses/pick" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="addresses/new" />
        <Stack.Screen name="pro/become" />
        <Stack.Screen name="pro/quote/[orderId]" />
        <Stack.Screen name="pro/subscription" />
        <Stack.Screen name="pro/categories" />
        <Stack.Screen name="profile/edit" />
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
