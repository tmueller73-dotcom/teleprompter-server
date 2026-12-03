import { useEffect, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

export function useWakeLock(active: boolean) {
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!active) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const requestLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (nav.wakeLock) {
          sentinel = await nav.wakeLock.request('screen');
          if (!cancelled) setLocked(true);
        }
      } catch {
        // Wake Lock may be unavailable on non-HTTPS LAN origins; fail gracefully
        if (!cancelled) setLocked(false);
      }
    };

    requestLock();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      sentinel?.release().catch(() => {});
      setLocked(false);
    };
  }, [active]);

  return locked;
}
