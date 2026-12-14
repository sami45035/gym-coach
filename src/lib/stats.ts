import type { Exercise, LoggedSet, Muscle, Workout } from './types';

/**
 * Estimated one-rep max (Epley). Only for weighted sets counted in reps, up to 15 reps,
 * where the formula is reasonable. Null otherwise.
 */
export function e1rm(set: LoggedSet, ex?: Exercise): number | null {
  if (set.weight <= 0 || (ex?.repUnit && ex.repUnit !== 'reps') || set.reps > 15) return null;
  if (set.reps === 1) return set.weight;
  return Math.round(set.weight * (1 + set.reps / 30) * 10) / 10;
}

/** True when the exercise is tracked by reps at bodyweight rather than by load. */
export function isRepsOnly(ex?: Exercise): boolean {
  return !!ex?.bodyweight;
}

/** Comparable "how strong was this set" score: e1RM for weighted sets, reps for bodyweight. */
export function setScore(set: LoggedSet, ex?: Exercise): number | null {
  if (set.weight === 0) return isRepsOnly(ex) ? set.reps : null;
  return e1rm(set, ex);
}

export interface SessionSummary {
  workoutId: number;
  date: string;
  sets: LoggedSet[];
  /** Best e1RM, or best reps for bodyweight exercises. Null if no set qualifies. */
  bestScore: number | null;
  topWeight: number;
  volume: number;
}

/** True if `a` happened before `b` (date, then start time). */
export function isBefore(a: Pick<Workout, 'date' | 'startedAt'>, b: Pick<Workout, 'date' | 'startedAt'>): boolean {
  return a.date < b.date || (a.date === b.date && a.startedAt < b.startedAt);
}

export function sortChronological<T extends Pick<Workout, 'date' | 'startedAt'>>(ws: T[]): T[] {
  return [...ws].sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
}

/** One row per finished workout that includes the exercise, oldest first. */
export function sessionsFor(exerciseId: string, workouts: Workout[], ex?: Exercise): SessionSummary[] {
  const rows: SessionSummary[] = [];
  for (const w of sortChronological(workouts.filter((w) => w.status === 'done'))) {
    const sets = w.entries.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets);
    if (sets.length === 0) continue;
    const scores = sets.map((s) => setScore(s, ex)).filter((v): v is number => v !== null);
    rows.push({
      workoutId: w.id!,
      date: w.date,
      sets,
      bestScore: scores.length ? Math.max(...scores) : null,
      topWeight: Math.max(...sets.map((s) => s.weight)),
      volume: sets.reduce((n, s) => n + s.weight * s.reps, 0),
    });
  }
  return rows;
}

export interface Records {
  best?: { value: number; date: string };
  heaviest?: { weight: number; reps: number; date: string };
  sessions: number;
}

export function recordsFrom(sessions: SessionSummary[]): Records {
  const r: Records = { sessions: sessions.length };
  for (const s of sessions) {
    if (s.bestScore !== null && (!r.best || s.bestScore > r.best.value)) r.best = { value: s.bestScore, date: s.date };
    for (const set of s.sets) {
      if (set.weight > 0 && (!r.heaviest || set.weight > r.heaviest.weight || (set.weight === r.heaviest.weight && set.reps > r.heaviest.reps))) {
        r.heaviest = { weight: set.weight, reps: set.reps, date: s.date };
      }
    }
  }
  return r;
}

export type PrKind = 'best' | 'heaviest';

/**
 * Which sets of this session beat every earlier session. At most one set is flagged per kind
 * (the session's best), and only when there is an earlier session to beat.
 */
export function personalRecords(sets: LoggedSet[], earlier: Records, ex?: Exercise): Map<number, PrKind[]> {
  const flags = new Map<number, PrKind[]>();
  if (earlier.sessions === 0) return flags;
  const add = (i: number, k: PrKind) => flags.set(i, [...(flags.get(i) ?? []), k]);

  let bestIdx = -1;
  let bestVal = -Infinity;
  sets.forEach((s, i) => {
    const v = setScore(s, ex);
    if (v !== null && v > bestVal) { bestVal = v; bestIdx = i; }
  });
  if (bestIdx >= 0 && (earlier.best === undefined || bestVal > earlier.best.value)) add(bestIdx, 'best');

  let heavyIdx = -1;
  sets.forEach((s, i) => {
    if (s.weight > 0 && (heavyIdx === -1 || s.weight > sets[heavyIdx].weight)) heavyIdx = i;
  });
  if (heavyIdx >= 0 && earlier.heaviest !== undefined && sets[heavyIdx].weight > earlier.heaviest.weight) add(heavyIdx, 'heaviest');
  return flags;
}

// ---------- weeks and muscles ----------

/** Monday of the week containing `iso` (yyyy-mm-dd), as yyyy-mm-dd. */
export function weekStart(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - dow);
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Main muscle counts a full set; each other listed muscle counts half. */
export const SECONDARY_SHARE = 0.5;

export interface MuscleWeek {
  muscle: Muscle;
  sets: number;
  /** exercise id -> sets contributed (already weighted). */
  from: Map<string, number>;
}

export function weeklySets(workouts: Workout[], byId: Map<string, Exercise>, week: string): MuscleWeek[] {
  const end = addDays(week, 7);
  const totals = new Map<Muscle, MuscleWeek>();
  for (const w of workouts) {
    if (w.status !== 'done' || w.date < week || w.date >= end) continue;
    for (const e of w.entries) {
      const ex = byId.get(e.exerciseId);
      if (!ex) continue;
      ex.muscles.forEach((m, i) => {
        const share = (i === 0 ? 1 : SECONDARY_SHARE) * e.sets.length;
        const row = totals.get(m) ?? { muscle: m, sets: 0, from: new Map() };
        row.sets += share;
        row.from.set(ex.id, (row.from.get(ex.id) ?? 0) + share);
        totals.set(m, row);
      });
    }
  }
  return [...totals.values()].sort((a, b) => b.sets - a.sets);
}
