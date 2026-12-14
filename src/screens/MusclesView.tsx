import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { allExercises, finishedWorkouts, localDate } from '../lib/db';
import { addDays, weekStart, weeklySets } from '../lib/stats';
import { formatDate } from '../lib/format';

/** Muscle-building range most guidelines give for hard sets per muscle per week. */
export const TARGET_LOW = 10;
export const TARGET_HIGH = 20;

export function MusclesView() {
  const thisWeek = weekStart(localDate());
  const [week, setWeek] = useState(thisWeek);
  const [open, setOpen] = useState<string | null>(null);
  const workouts = useLiveQuery(finishedWorkouts, []);
  const library = useLiveQuery(allExercises, []) ?? [];
  const byId = useMemo(() => new Map(library.map((e) => [e.id, e])), [library]);
  if (!workouts) return null;

  const rows = weeklySets(workouts, byId, week);
  const scaleMax = Math.max(TARGET_HIGH + 4, ...rows.map((r) => r.sets));
  const pct = (v: number) => `${(v / scaleMax) * 100}%`;
  const sessions = workouts.filter((w) => w.date >= week && w.date < addDays(week, 7)).length;

  return (
    <div>
      <div className="week-nav">
        <button aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}>‹</button>
        <div>
          <b>{week === thisWeek ? 'This week' : `Week of ${formatDate(week)}`}</b>
          <div className="small muted">{sessions} workout{sessions === 1 ? '' : 's'}</div>
        </div>
        <button aria-label="Next week" disabled={week >= thisWeek} onClick={() => setWeek(addDays(week, 7))}>›</button>
      </div>

      {rows.length === 0 ? (
        <p className="placeholder">No sets logged this week.</p>
      ) : (
        <>
          <p className="small muted">
            Hard sets per muscle. The main muscle of an exercise gets 1 per set, the others ½. The dashed lines mark {TARGET_LOW}–{TARGET_HIGH} sets, a common muscle-building range.
          </p>
          <ul className="bars" aria-label="Sets per muscle this week">
            {rows.map((r) => (
              <li key={r.muscle}>
                <button className="bar-row" onClick={() => setOpen(open === r.muscle ? null : r.muscle)} aria-expanded={open === r.muscle}>
                  <span className="bar-label">{r.muscle}</span>
                  <span className="bar-track">
                    <span className="bar-ref" style={{ left: pct(TARGET_LOW) }} />
                    <span className="bar-ref" style={{ left: pct(TARGET_HIGH) }} />
                    <span className="bar" style={{ width: pct(r.sets) }} />
                  </span>
                  <span className="bar-value">{r.sets}</span>
                </button>
                {open === r.muscle && (
                  <div className="small muted bar-detail">
                    {[...r.from.entries()].map(([id, n]) => `${byId.get(id)?.name ?? id}: ${n}`).join(' · ')}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="bar-scale small muted">
            <span style={{ left: pct(TARGET_LOW) }}>{TARGET_LOW}</span>
            <span style={{ left: pct(TARGET_HIGH) }}>{TARGET_HIGH}</span>
          </div>
        </>
      )}
    </div>
  );
}
