import { describe, expect, it } from 'vitest';
import { coach, isLowerSession, restrictionFor } from './coach';
import { BUILT_IN_EXERCISES } from './library';
import type { Entry, Restriction, SessionType, Workout } from './types';

const byId = new Map(BUILT_IN_EXERCISES.map((e) => [e.id, e]));
let nextId = 1;
function w(date: string, sessionType: SessionType, entries: Entry[], extra: Partial<Workout> = {}): Workout {
  const startedAt = Date.parse(`${date}T18:00:00`);
  return { id: nextId++, date, sessionType, entries, exerciseIds: entries.map((e) => e.exerciseId), status: 'done', startedAt, finishedAt: startedAt + 50 * 60000, ...extra };
}
const sets = (weight: number, ...reps: number[]) => reps.map((r) => ({ weight, reps: r }));
const keys = (f: { key: string }[]) => f.map((x) => x.key);
const TODAY = '2026-12-16'; // Wednesday; last week = 7–13 Dec, the week before = 30 Nov–6 Dec

describe('coach', () => {
  it('says so when there is nothing to review', () => {
    expect(keys(coach({ workouts: [], byId, restrictions: [], today: TODAY }))).toEqual(['empty']);
  });

  it('spots "ready to go up" when all top sets reach 12', () => {
    const f = coach({ workouts: [w('2026-12-14', 'Upper A', [{ exerciseId: 'triceps-pushdown', sets: sets(30, 12, 12, 12) }])], byId, restrictions: [], today: TODAY });
    const p = f.find((x) => x.key === 'progress-triceps-pushdown')!;
    expect(p.tone).toBe('good');
    expect(p.evidence[0]).toContain('30×12 ×3');
    // 11 reps on one set: not yet.
    const g = coach({ workouts: [w('2026-12-14', 'Upper A', [{ exerciseId: 'triceps-pushdown', sets: sets(30, 12, 12, 11) }])], byId, restrictions: [], today: TODAY });
    expect(keys(g)).not.toContain('progress-triceps-pushdown');
    // From an incomplete chat workout: same advice, with a caveat.
    const c = coach({ workouts: [w('2026-12-14', 'Upper A', [{ exerciseId: 'triceps-pushdown', sets: sets(30, 12, 12) }], { note: 'From the chat' })], byId, restrictions: [], today: TODAY });
    expect(c.find((x) => x.key === 'progress-triceps-pushdown')?.detail).toContain('incomplete workouts');
    expect(p.detail).not.toContain('incomplete');
  });

  it('flags a stall after 3+ weeks without beating the best, with the sessions as evidence', () => {
    const ws = [
      w('2026-11-20', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(20, 8) }]), // best: 25.3
      w('2026-11-27', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(17.5, 10) }]),
      w('2026-12-07', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(15, 12, 12) }]),
    ];
    const s = coach({ workouts: ws, byId, restrictions: [], today: TODAY }).find((x) => x.key === 'stall-incline-db-press')!;
    expect(s.tone).toBe('warn');
    expect(s.detail).toContain('est. 1RM 25.3 kg');
    expect(s.evidence).toHaveLength(3);
    // Same history, but the best was only 2 weeks ago: no stall.
    const recent = coach({ workouts: ws, byId, restrictions: [], today: '2026-12-08' });
    expect(keys(recent)).not.toContain('stall-incline-db-press');
  });

  it('flags three drops in a row', () => {
    const ws = [
      w('2026-12-08', 'Upper A', [{ exerciseId: 'pec-deck', sets: sets(25, 12) }]),
      w('2026-12-11', 'Upper B', [{ exerciseId: 'pec-deck', sets: sets(25, 10) }]),
      w('2026-12-14', 'Upper A', [{ exerciseId: 'pec-deck', sets: sets(25, 8) }]),
    ];
    expect(keys(coach({ workouts: ws, byId, restrictions: [], today: TODAY }))).toContain('drop-pec-deck');
  });

  it('counts skipped leg days over the last two weeks, from the first logged week only', () => {
    const ws = [
      w('2026-11-30', 'Upper A', []), w('2026-12-01', 'Lower A', [{ exerciseId: 'leg-press', sets: sets(100, 10) }]),
      w('2026-12-07', 'Upper A', [{ exerciseId: 'lat-pulldown', sets: sets(40, 12) }]),
    ];
    const f = coach({ workouts: ws, byId, restrictions: [], today: TODAY }).find((x) => x.key === 'legs-skipped')!;
    expect(f.title).toBe('Legs skipped 3 times in the last 2 weeks');
    expect(f.evidence).toEqual(['Week of Mon 30 Nov: 1 of 2 leg days', 'Week of Mon 7 Dec: 0 of 2 leg days']);
  });

  it('counts an "Other" session as a leg day when most sets are lower body', () => {
    expect(isLowerSession(w('2026-12-05', 'Other', [{ exerciseId: 'goblet-squat', sets: sets(35, 10) }]), byId)).toBe(true);
    expect(isLowerSession(w('2026-12-04', 'Other', [{ exerciseId: 'pec-deck', sets: sets(25, 12, 12) }, { exerciseId: 'goblet-squat', sets: sets(20, 10) }]), byId)).toBe(false);
  });

  it('reports sessions and low volume for last week, with a caveat for incomplete chat workouts', () => {
    const ws = [w('2026-12-07', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(15, 12, 12) }], { note: 'From an imported log' })];
    const f = coach({ workouts: ws, byId, restrictions: [], today: TODAY });
    expect(f.find((x) => x.key === 'sessions')?.title).toBe('1 of 4 workouts last week');
    const v = f.find((x) => x.key === 'volume-low')!;
    expect(v.title).toContain('chest');
    expect(v.detail).toContain('incomplete');
  });

  it('notes a session over the cap', () => {
    const many = ['incline-db-press', 'pec-deck', 'lat-pulldown', 'seated-cable-row', 'lateral-raise', 'triceps-pushdown', 'db-curl']
      .map((id) => ({ exerciseId: id, sets: sets(10, 10) }));
    const f = coach({ workouts: [w('2026-12-14', 'Upper A', many)], byId, restrictions: [], today: TODAY });
    expect(f.find((x) => x.key.startsWith('cap-'))?.evidence[0]).toBe('7 exercises, 50 min');
  });

  it('celebrates a record from the last 7 days', () => {
    const ws = [
      w('2026-12-07', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(15, 12) }]),
      w('2026-12-14', 'Upper A', [{ exerciseId: 'incline-db-press', sets: sets(20, 10) }]),
    ];
    const pr = coach({ workouts: ws, byId, restrictions: [], today: TODAY }).find((x) => x.key.startsWith('pr-incline'))!;
    expect(pr.detail).toContain('20×10');
  });
});

describe('restrictions', () => {
  const lowerPaused: Restriction = { scope: 'lower', mode: 'paused', note: 'test: rest legs', createdAt: 0 };

  it('applies the exercise’s own restriction before its region’s', () => {
    const lightLegPress: Restriction = { scope: 'exercise', exerciseId: 'leg-press', mode: 'light', createdAt: 0 };
    expect(restrictionFor(byId.get('leg-press'), [lowerPaused, lightLegPress])?.mode).toBe('light');
    expect(restrictionFor(byId.get('goblet-squat'), [lowerPaused])?.mode).toBe('paused');
    expect(restrictionFor(byId.get('pec-deck'), [lowerPaused])).toBeUndefined();
    expect(restrictionFor(byId.get('lying-leg-raise'), [lowerPaused])).toBeUndefined(); // abs: neither region
  });

  it('never suggests more weight, stalls or drops on restricted exercises, and does not count paused leg days', () => {
    const ws = [
      w('2026-12-07', 'Upper A', [{ exerciseId: 'lat-pulldown', sets: sets(40, 12) }]),
      w('2026-12-14', 'Lower A', [{ exerciseId: 'goblet-squat', sets: sets(30, 12, 12) }]),
    ];
    const without = keys(coach({ workouts: ws, byId, restrictions: [], today: TODAY }));
    expect(without).toContain('progress-goblet-squat');
    expect(without).toContain('legs-skipped');

    const f = coach({ workouts: ws, byId, restrictions: [lowerPaused], today: TODAY });
    const k = keys(f);
    expect(k[0]).toBe('restrictions');
    expect(f[0].evidence).toEqual(['Lower body: paused (“test: rest legs”)']);
    expect(k).not.toContain('progress-goblet-squat');
    expect(k).not.toContain('legs-skipped');
    expect(k).toContain('legs-paused');
    // Low-volume advice skips lower-body muscles while restricted.
    expect(f.find((x) => x.key === 'volume-low')?.title ?? '').not.toMatch(/quads|hamstrings|glutes/);
  });
});
