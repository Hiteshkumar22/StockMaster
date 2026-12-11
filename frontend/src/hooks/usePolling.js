import { useEffect, useRef } from 'react';

/**
 * Visibility-aware polling hook compatible with serverless architectures like Vercel.
 * Automatically pauses when the browser tab is hidden and resumes immediately when visible.
 */
export function usePolling(callback, intervalMs = 8000, enabled = true) {
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return undefined;

    let timerId = null;

    const tick = () => {
      if (document.visibilityState === 'visible') {
        savedCallback.current();
      }
    };

    const start = () => {
      if (timerId) clearInterval(timerId);
      timerId = setInterval(tick, intervalMs);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        savedCallback.current();
      }
    };

    start();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (timerId) clearInterval(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [intervalMs, enabled]);
}
