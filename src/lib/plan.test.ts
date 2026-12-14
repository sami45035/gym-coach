import { describe, expect, it } from 'vitest';
import { generatePlan, nextSession } from './plan';
import { DEFAULT_TEMPLATES } from './templates';
import { BUILT_IN_EXERCISES } from './library';
import type { Entry, Restriction, SessionType, Template, Workout } from './types';

const byId = new Map(BUILT_IN_EXERCISES.map((e) => [e.id, e]));
let nextId = 1;
function w(date: string, sessionType: SessionType, entries: Entry[], extra: Partial<Workout> = {}): Workout {
  const startedAt = Date.parse(`${date}T18:00:00`);
  return { id: nextId++, date, sessionType, entries, exerciseIds: entries.map((e) => e.exerciseId), status: 'done', startedAt, finishedAt: startedAt + 3000000, ...extra };
}
const sets = (weight: number, ...reps: number[]) => reps.map((r) => ({ weight, reps: r }));
const TODAY = '2026-12-16';
const base = { templates: DEFAULT_TEMPLATES, byId, restrictions: [] as Restriction[], today: TODAY };
const item = (p: ReturnType<typeof generatePlan>, type: string, id: string) => p.days.find((d) => d.sessionType === type)?.items.find((i) => i.exerciseId === id);

describe('rotation', () => {
  it('continues from the last Upper/Lower workout, ignoring "Other"', () => {
    expect(nextSession([])).toBe('Upper A');
    expect(nextSession([w('2026-12-10', 'Upper B', []), w('2026-12-12', 'Other', [])])).toBe('Lower B');
    expect(nextSession([w('2026-12-12', 'Lower B', [])])).toBe('Upper A');
  });

  it('plans as many days as the settings say, in rotation', () => {
    const p = generatePlan({ ...base, workouts: [w('2026-12-14', 'Upper A', [])], settings: { daysPerWeek: 3, repTop: 12, stallWeeks: 3 } });
    expect(p.days.map((d) => d.sessionType)).toEqual(['Lower A', 'Upper B', 'Lower B']);
  });
});

describe('targets', () => {
  it('goes up 2.5 kg when every set reached the top of the range', () => {
    const p = generatePlan({ ...base, workouts: [w('2026-12-14', 'Upper A', [{ exerciseId: 'triceps-pushdown', sets: sets(30, 12, 12) }])] });
    const i = item(p, 'Upper A', 'triceps-pushdown')!;
    expect(i).toMatchObject({ targetWeight: 32.5, status: 'up' });
    expect(i.why).toContain('every set reached 12');
  });

  it('keeps the weight and asks for reps otherwise', () => {
    const p = generatePlan({ ...base, workouts: [w('2026-12-14', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(20, 10, 8) }])] });
    expect(item(p, 'Upper A', 'incline-db-press')).toMatchObject({ targetWeight: 20, status: 'normal' });
  });

  it('leaves the weight to the user the first time, and says when last time came from the chat', () => {
    const p = generatePlan({ ...base, workouts: [w('2026-12-07', 'Upper A', [{ exerciseId: 'lat-pulldown', sets: sets(40, 12) }], { note: 'chat' })] });
    expect(item(p, 'Upper A', 'pec-deck')).toMatchObject({ targetWeight: null, status: 'new' });
    expect(item(p, 'Upper A', 'lat-pulldown')?.why).toContain('from the chat');
    expect(item(p, 'Lower A', 'lying-leg-raise')).toMatchObject({ targetWeight: 0, status: 'new' });
  });

  it('makes a stalled exercise lighter for a week', () => {
    const ws = [
      w('2026-11-20', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(20, 8) }]),
      w('2026-11-27', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(17.5, 10) }]),
      w('2026-12-07', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(17.5, 9, 9) }]),
    ];
    const p = generatePlan({ ...base, workouts: ws });
    const i = item(p, 'Upper A', 'incline-db-press')!;
    expect(i).toMatchObject({ status: 'deload', sets: 2, targetWeight: 15 }); // 90% of 17.5 = 15.75 → 15
    expect(i.why).toContain('stalled');
    expect(p.deloadWeek).toBe(false);
  });
});

describe('restrictions and caps', () => {
  it('leaves paused exercises out, keeps "light only" at the same weight', () => {
    const ws = [w('2026-12-14', 'Lower A', [{ exerciseId: 'goblet-squat', sets: sets(30, 12, 12) }, { exerciseId: 'leg-curl', sets: sets(30, 12, 12) }])];
    const restrictions: Restriction[] = [
      { scope: 'exercise', exerciseId: 'goblet-squat', mode: 'light', createdAt: 0 },
      { scope: 'exercise', exerciseId: 'leg-extension', mode: 'paused', createdAt: 0 },
    ];
    const p = generatePlan({ ...base, workouts: ws, restrictions });
    expect(item(p, 'Lower A', 'goblet-squat')).toMatchObject({ targetWeight: 30, status: 'light' }); // no +2.5 despite 12s
    expect(item(p, 'Lower A', 'leg-curl')?.targetWeight).toBe(32.5);
    const day = p.days.find((d) => d.sessionType === 'Lower A')!;
    expect(day.leftOut).toEqual([{ exerciseId: 'leg-extension', reason: 'paused by your restriction' }]);
  });

  it('marks lower days paused when the whole lower body is paused, keeping core work', () => {
    const p = generatePlan({ ...base, workouts: [], restrictions: [{ scope: 'lower', mode: 'paused', createdAt: 0 }] });
    const lowerA = p.days.find((d) => d.sessionType === 'Lower A')!;
    expect(lowerA.paused).toBe(true);
    expect(lowerA.items.map((i) => i.exerciseId)).toEqual(['lying-leg-raise']);
    expect(p.days.find((d) => d.sessionType === 'Upper A')!.paused).toBe(false);
  });

  it('keeps a session to 6 exercises', () => {
    const big: Template = { sessionType: 'Upper A', items: ['incline-db-press', 'pec-deck', 'lat-pulldown', 'seated-cable-row', 'lateral-raise', 'triceps-pushdown', 'db-curl'].map((exerciseId) => ({ exerciseId, sets: 2, repLow: 8, repHigh: 12 })) };
    const p = generatePlan({ ...base, templates: [big, ...DEFAULT_TEMPLATES.slice(1)], workouts: [] });
    const day = p.days.find((d) => d.sessionType === 'Upper A')!;
    expect(day.items).toHaveLength(6);
    expect(day.leftOut[0]).toEqual({ exerciseId: 'db-curl', reason: 'over your 6-exercise cap' });
  });

  it('turns the whole week lighter when 3+ exercises are stalled or going down', () => {
    const drop = (id: string) => [12, 10, 8].map((r, k) => w(`2026-12-${String(8 + k * 3).padStart(2, '0')}`, 'Upper A', [{ exerciseId: id, sets: sets(20, r) }]));
    const ws = [...drop('pec-deck'), ...drop('lat-pulldown'), ...drop('triceps-pushdown'), w('2026-12-12', 'Lower A', [{ exerciseId: 'leg-curl', sets: sets(30, 12, 12) }])];
    const p = generatePlan({ ...base, workouts: ws });
    expect(p.deloadWeek).toBe(true);
    expect(item(p, 'Lower A', 'leg-curl')).toMatchObject({ status: 'deload', targetWeight: 25 }); // 90% of 30 = 27 → 25
  });
});
