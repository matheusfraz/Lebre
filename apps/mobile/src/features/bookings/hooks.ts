import { useEffect, useState } from 'react';

/** The time, read again every half minute: a screen left open notices the booked day and the 30 minutes of a late professional. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
