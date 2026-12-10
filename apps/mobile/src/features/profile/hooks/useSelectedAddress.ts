import type { Address } from '@lebre/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/features/auth/session';
import { keys, queryClient } from '@/lib/query';
import { defaultAddressOf, useAddresses } from '../api';

const storageKey = (userId: string) => `lebre.selectedAddress.${userId}`;

/**
 * Where the person is looking now ("Entregar em", as in delivery apps): picked on the home screen,
 * remembered on this phone for each account. Its city chooses the professionals shown, and new orders
 * start on it. It never changes the default address or the profile. Falls back to the default address.
 */
export function useSelectedAddress() {
  const { me } = useSession();
  const addresses = useAddresses();
  const userId = me?.id ?? '';
  const stored = useQuery({
    queryKey: keys.selectedAddress(userId),
    queryFn: () => AsyncStorage.getItem(storageKey(userId)),
    enabled: !!userId,
    staleTime: Infinity,
  });

  const list = addresses.data ?? [];
  const address: Address | undefined = list.find((a) => a.id === stored.data) ?? defaultAddressOf(list);

  async function select(id: string) {
    if (!userId) return;
    queryClient.setQueryData(keys.selectedAddress(userId), id);
    await AsyncStorage.setItem(storageKey(userId), id);
  }

  return { address, addresses, select, isLoading: addresses.isLoading || stored.isLoading };
}
