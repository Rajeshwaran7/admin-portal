import { useEffect, useRef, useState } from 'react';

export function useThrottle<T>(value: T, intervalMs = 200): T {
  const [throttled, setThrottled] = useState<T>(value);
  const lastUpdatedRef = useRef<number>(Date.now());

  useEffect(() => {
    const now = Date.now();
    const elapsed = now - lastUpdatedRef.current;

    if (elapsed >= intervalMs) {
      lastUpdatedRef.current = now;
      setThrottled(value);
      return;
    }

    const timer = window.setTimeout(() => {
      lastUpdatedRef.current = Date.now();
      setThrottled(value);
    }, intervalMs - elapsed);

    return () => window.clearTimeout(timer);
  }, [value, intervalMs]);

  return throttled;
}
