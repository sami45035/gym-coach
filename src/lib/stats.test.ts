import { describe, expect, it } from 'vitest';
import { addDays, e1rm, personalRecords, recordsFrom, sessionsFor, weekStart, weeklySets } from './stats';
import { BUILT_IN_EXERCISES } from './library';
import type { Entry, SessionType, Workout } from './types';

const byId = new Map(BUILT_IN_EXERCISES.map((e) => [e.id, e]));
let nextId = 1;
function w(date: string, entries: Entry[], sessionType: SessionType = 'Upper A'): Workout {
  return { id: nextId++, date, sessionType, entries, exerciseIds: entries.map((e) => e.exerciseId), status: 'done', startedAt: Date.parse(date) };
}

describe('e1rm', () => {
  it('uses Epley for weighted rep sets', () => {
    expect(e1rm({ weight: 60, reps: 1 })).toBe(60);
    expect(e1rm({ weight: 60, reps: 10 })).toBe(80);
  });
  it('is null for bodyweight, very high reps, and timed/distance exercises', () => {
    expect(e1rm({ weight: 0, reps: 10 })).toBeNull();
    expect(e1rm({ weight: 20, reps: 25 })).toBeNull();
    expect(e1rm({ weight: 24, reps: 40 }, byId.get('farmers-carry'))).toBeNull();
  });
});

describe('sessions and records', () => {
  const history = [
    w('2026-12-07', [{ exerciseId: 'incline-db-press', sets: [{ weight: 15, reps: 12 }, { weight: 15, reps: 12 }] }]),
    w('2026-12-01', [{ exerciseId: 'incline-db-press', sets: [{ weight: 12.5, reps: 12 }] }]),
    w('2026-12-12', [{ exerciseId: 'lat-pulldown', sets: [{ weight: 40, reps: 12 }] }]),
  ];

  it('lists sessions oldest first, only those with the exercise', () => {
    const s = sessionsFor('incline-db-press', history, byId.get('incline-db-press'));
    expect(s.map((x) => x.date)).toEqual(['2026-12-01', '2026-12-07']);
    expect(s[1]).toMatchObject({ topWeight: 15, volume: 360, bestScore: 21 });
  });

  it('finds best e1RM and heaviest set', () => {
    const r = recordsFrom(sessionsFor('incline-db-press', history));
    expect(r).toEqual({ sessions: 2, best: { value: 21, date: '2026-12-07' }, heaviest: { weight: 15, reps: 12, date: '2026-12-07' } });
  });

  it('flags only the session-best set, and only when it beats earlier sessions', () => {
    const earlier = recordsFrom(sessionsFor('incline-db-press', history));
    const flags = personalRecords([{ weight: 15, reps: 12 }, { weight: 17.5, reps: 10 }, { weight: 17.5, reps: 8 }], earlier);
    expect([...flags.entries()]).toEqual([[1, ['best', 'heaviest']]]);
    expect(personalRecords([{ weight: 15, reps: 10 }], earlier).size).toBe(0);
    expect(personalRecords([{ weight: 100, reps: 5 }], { sessions: 0 }).size).toBe(0); // first time: nothing to beat
  });

  it('tracks reps for bodyweight exercises', () => {
    const lr = byId.get('lying-leg-raise');
    const earlier = recordsFrom(sessionsFor('lying-leg-raise', [w('2026-12-01', [{ exerciseId: 'lying-leg-raise', sets: [{ weight: 0, reps: 10 }] }])], lr));
    expect(earlier.best?.value).toBe(10);
    expect(earlier.heaviest).toBeUndefined();
    expect([...personalRecords([{ weight: 0, reps: 12 }], earlier, lr).entries()]).toEqual([[0, ['best']]]);
  });
});

describe('weeks', () => {
  it('weeks start on Monday', () => {
    expect(weekStart('2026-12-14')).toBe('2026-12-14'); // Monday
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // Sunday
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  });

  it('counts a full set for the main muscle and half for the others, within the week only', () => {
    const ws = [
      w('2026-12-14', [
        { exerciseId: 'incline-db-press', sets: [{ weight: 15, reps: 12 }, { weight: 15, reps: 12 }] }, // chest, shoulders, triceps
        { exerciseId: 'triceps-pushdown', sets: [{ weight: 30, reps: 12 }] },
      ]),
      w('2026-12-13', [{ exerciseId: 'leg-press', sets: [{ weight: 130, reps: 10 }] }], 'Lower A'), // previous week
    ];
    const rows = weeklySets(ws, byId, '2026-12-14');
    const get = (m: string) => rows.find((r) => r.muscle === m)?.sets;
    expect(get('chest')).toBe(2);
    expect(get('shoulders')).toBe(1);
    expect(get('triceps')).toBe(2); // 1 from presses (2 × 0.5) + 1 pushdown
    expect(get('quads')).toBeUndefined();
    expect(rows.find((r) => r.muscle === 'triceps')?.from.get('triceps-pushdown')).toBe(1);
  });
});
