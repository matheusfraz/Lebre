import type { Address } from '@lebre/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/features/auth/session';
import { keys, queryClient } from '@/lib/query';
import { useAddresses } from '../api';

const storageKey = (userId: string) => `lebre.selectedAddress.${userId}`;

/**
 * The address the person is using now ("Entregar em", as in delivery apps): picked on the home screen,
 * remembered on this phone for each account. Falls back to the first saved address.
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
  const address: Address | undefined = list.find((a) => a.id === stored.data) ?? list[0];

  async function select(id: string) {
    if (!userId) return;
    queryClient.setQueryData(keys.selectedAddress(userId), id);
    await AsyncStorage.setItem(storageKey(userId), id);
  }

  return { address, addresses, select, isLoading: addresses.isLoading || stored.isLoading };
}
