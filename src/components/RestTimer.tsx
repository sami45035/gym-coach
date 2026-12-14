import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getRestSeconds } from '../lib/settings';
import { buzz } from '../lib/platform';
import { formatClock } from '../lib/format';

interface RestTimerApi {
  start: (seconds?: number) => void;
}

const Ctx = createContext<RestTimerApi>({ start: () => {} });

export function useRestTimer(): RestTimerApi {
  return useContext(Ctx);
}

/** Counts down from the end time, so it stays right if the phone sleeps or the tab is in the background. */
export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  const start = useCallback((seconds?: number) => {
    setEndsAt(Date.now() + (seconds ?? getRestSeconds()) * 1000);
    setNow(Date.now());
  }, []);

  useEffect(() => {
    if (endsAt === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [endsAt]);

  const remaining = endsAt === null ? 0 : (endsAt - now) / 1000;
  const done = endsAt !== null && remaining <= 0;

  useEffect(() => {
    if (done) void buzz();
  }, [done]);

  return (
    <Ctx.Provider value={{ start }}>
      {children}
      {endsAt !== null && (
        <div className={`rest-bar ${done ? 'done' : ''}`} role="timer" aria-live="polite">
          <span className="rest-label">{done ? 'Rest over, go!' : 'Rest'}</span>
          <span className="rest-clock">{formatClock(done ? 0 : Math.ceil(remaining))}</span>
          {!done && <button onClick={() => setEndsAt((e) => (e ?? Date.now()) + 15000)}>+15s</button>}
          <button onClick={() => setEndsAt(null)}>{done ? 'OK' : 'Skip'}</button>
        </div>
      )}
    </Ctx.Provider>
  );
}
