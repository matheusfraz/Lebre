import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import { api } from './api';
import { env } from './env';

/** The token this phone registered on the API, kept so signing out can remove it. */
const TOKEN_KEY = 'lebre.push.token';
const SIGN_OUT_WAIT_MS = 3000;

/** The conversation on screen, if any: its messages show up there, so they do not ring. */
let openConversation: string | null = null;

const conversationOf = (n: Notifications.Notification) => {
  const data = n.request.content.data;
  return data?.type === 'message.created' ? data.conversationId : undefined;
};

// Only asked while the app is open; with it closed or in the background the phone always rings.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const show = !openConversation || conversationOf(notification) !== openConversation;
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
  },
});

/** Asks permission, gets the Expo push token and registers it on the API. Silent when not possible. */
export async function registerForPush(): Promise<void> {
  if (env.demo || Platform.OS === 'web' || !Device.isDevice) return;
  try {
    if (Platform.OS === 'android') {
      // The API sends to this channel (notifications.service.ts). High importance: sound and a banner on top.
      await Notifications.setNotificationChannelAsync('default', { name: 'Lebre', importance: Notifications.AndroidImportance.HIGH });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== Notifications.PermissionStatus.GRANTED) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== Notifications.PermissionStatus.GRANTED) return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: pushToken } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await api('/users/me/devices', { method: 'POST', body: { pushToken, platform: Platform.OS } });
    await AsyncStorage.setItem(TOKEN_KEY, pushToken);
  } catch (e) {
    // Push is optional; the app works without it.
    if (__DEV__) console.warn('Push notifications are off on this phone:', e);
  }
}

/** Before signing out: this phone stops ringing for the account. Offline, it gives up after a moment. */
export async function unregisterFromPush(): Promise<void> {
  if (env.demo || Platform.OS === 'web') return;
  try {
    const pushToken = await AsyncStorage.getItem(TOKEN_KEY);
    if (!pushToken) return;
    await Promise.race([
      api(`/users/me/devices/${encodeURIComponent(pushToken)}`, { method: 'DELETE' }),
      new Promise((resolve) => setTimeout(resolve, SIGN_OUT_WAIT_MS)),
    ]);
    await AsyncStorage.removeItem(TOKEN_KEY);
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    // Signing out goes on anyway.
  }
}

/** While this chat is on screen its messages do not ring, and the ones waiting in the phone's list are cleared. */
export function useQuietConversation(id: string): void {
  useFocusEffect(
    useCallback(() => {
      openConversation = id;
      if (Platform.OS !== 'web') void clearConversation(id);
      return () => {
        if (openConversation === id) openConversation = null;
      };
    }, [id]),
  );
}

async function clearConversation(id: string): Promise<void> {
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      shown.filter((n) => conversationOf(n) === id).map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
    );
  } catch {
    // They stay in the list until the person clears them.
  }
}

/** Tapping a notification opens what it is about, also when the tap is what started the app. Used by the tabs, once signed in. */
export function useNotificationTaps(): void {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse) => {
      // Handled once: it would come back the next time the app opens.
      Notifications.clearLastNotificationResponse();
      const href = screenOf(response.notification.request.content.data ?? {});
      if (href && conversationOf(response.notification) !== (openConversation ?? '')) router.push(href);
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last);
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);
}

/** What a notification opens, by the ids the API puts in it (`data` in the API's `notifications.enqueue`) or else by its type. */
export function screenOf(data: Record<string, unknown>): Href | null {
  const id = (key: string) => (typeof data[key] === 'string' ? data[key] : null);
  const [conversation, booking, order] = [id('conversationId'), id('bookingId'), id('orderId')];
  if (conversation) return { pathname: '/chats/[id]', params: { id: conversation } };
  if (booking) return { pathname: '/bookings/[id]', params: { id: booking } };
  if (order) return { pathname: '/orders/[id]', params: { id: order } };
  const type = id('type') ?? '';
  if (type.startsWith('subscription.')) return '/pro/subscription';
  if (type === 'verification.rejected') return '/pro/verification';
  if (type === 'verification.approved') return '/work';
  if (type === 'demand.professional_available') return '/orders/new';
  return null;
}
