import { useState } from 'react';

/** Loads the page again. The spinner stays until the promise ends. */
export type Refresh = () => unknown;

/**
 * Props of a `RefreshControl` whose spinner is only for a pull of the person. Never tie it to `isRefetching`: the lists
 * also load by themselves (when a tab opens, with a notification), and on an iPhone each of those would push the page
 * down, where it could stay if the tab changed before the end.
 */
export function usePulledRefresh(refresh: Refresh | undefined) {
  const [refreshing, setRefreshing] = useState(false);
  async function pull() {
    setRefreshing(true);
    try {
      await refresh?.();
    } finally {
      setRefreshing(false);
    }
  }
  return { refreshing, onRefresh: () => void pull() };
}
