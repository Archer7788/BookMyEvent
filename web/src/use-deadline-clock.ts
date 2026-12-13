import { useEffect, useState } from 'react';

export function useDeadlineClock(deadlines: readonly string[]): number {
  const [lastTick, setLastTick] = useState(Date.now);

  useEffect(() => {
    const next = deadlines.reduce((earliest, timestamp) => {
      const deadline = Date.parse(timestamp);
      return deadline > lastTick ? Math.min(deadline, earliest) : earliest;
    }, Infinity);
    if (!Number.isFinite(next)) return;

    const delay = Math.min(2_147_483_647, Math.max(1, next - Date.now()));
    const timeout = window.setTimeout(() => setLastTick(Date.now()), delay);
    return () => window.clearTimeout(timeout);
  }, [deadlines, lastTick]);

  return Math.max(lastTick, Date.now());
}
