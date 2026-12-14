import Dexie, { type EntityTable } from 'dexie';
import type { Entry, Exercise, LoggedSet, PlannedItem, Restriction, SessionType, Template, Workout } from './types';
import { DEFAULT_TEMPLATES } from './templates';
import { MUSCLES, SESSION_TYPES } from './types';
import { BUILT_IN_EXERCISES } from './library';
import { slugify } from './match';
import { isBefore } from './stats';

export class GymDB extends Dexie {
  workouts!: EntityTable<Workout, 'id'>;
  customExercises!: EntityTable<Exercise, 'id'>;
  restrictions!: EntityTable<Restriction, 'id'>;
  templates!: EntityTable<Template, 'sessionType'>;

  constructor(name = 'gym-coach') {
    super(name);
    this.version(1).stores({
      workouts: '++id, date, status, *exerciseIds',
      customExercises: 'id, name',
    });
    // v2 (Phase 3): restrictions set by the user from their physio's advice.
    this.version(2).stores({ restrictions: '++id, scope, exerciseId' });
    // v3 (Phase 4): the user's editable session templates.
    this.version(3).stores({ templates: 'sessionType' });
  }
}

export const db = new GymDB();

// ---------- dates ----------

export function localDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ---------- exercises ----------

export async function allExercises(): Promise<Exercise[]> {
  const custom = await db.customExercises.toArray();
  return [...BUILT_IN_EXERCISES, ...custom];
}

export async function addCustomExercise(input: Pick<Exercise, 'name' | 'muscles'> & Partial<Exercise>): Promise<Exercise> {
  const name = input.name.trim();
  if (!name) throw new Error('Give the exercise a name');
  const base = `custom-${slugify(name) || 'exercise'}`;
  let id = base;
  for (let n = 2; (await db.customExercises.get(id)) !== undefined; n++) id = `${base}-${n}`;
  const ex: Exercise = {
    id,
    name,
    muscles: input.muscles,
    aliases: input.aliases ?? [],
    bodyweight: input.bodyweight || undefined,
    perHand: input.perHand || undefined,
    repUnit: input.repUnit,
    custom: true,
  };
  await db.customExercises.add(ex);
  return ex;
}

// ---------- workouts ----------

function withIds(w: Workout): Workout {
  return { ...w, exerciseIds: [...new Set(w.entries.map((e) => e.exerciseId))] };
}

export async function getActiveWorkout(): Promise<Workout | undefined> {
  return db.workouts.where('status').equals('active').first();
}

/**
 * Starts a workout. With `plan`, the planned exercises are added (no sets yet) and their
 * targets kept on the workout; exercises left without sets are dropped when it's finished.
 */
export async function startWorkout(sessionType: SessionType, date = localDate(), plan?: PlannedItem[]): Promise<Workout> {
  const active = await getActiveWorkout();
  if (active) return active;
  const entries: Entry[] = (plan ?? []).map((p) => ({ exerciseId: p.exerciseId, sets: [] }));
  const w: Workout = withIds({ date, sessionType, entries, exerciseIds: [], status: 'active', startedAt: Date.now(), ...(plan?.length ? { plan } : {}) });
  w.id = await db.workouts.add(w);
  return w;
}

/** A finished workout for an earlier day, e.g. typed in from a paper log. */
export async function createPastWorkout(sessionType: SessionType, date: string): Promise<Workout> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Pick a date');
  if (date > localDate()) throw new Error('That date is in the future');
  const startedAt = new Date(`${date}T12:00:00`).getTime();
  const w: Workout = { date, sessionType, entries: [], exerciseIds: [], status: 'done', startedAt, finishedAt: startedAt };
  w.id = await db.workouts.add(w);
  return w;
}

/** Deletes a finished workout that has no sets (e.g. a past workout opened and left empty). */
export async function deleteIfEmpty(id: number): Promise<void> {
  const w = await db.workouts.get(id);
  if (w && w.status === 'done' && w.entries.every((e) => e.sets.length === 0)) await db.workouts.delete(id);
}

/** Read-modify-write in one transaction, always starting from the saved version. */
export async function mutateWorkout(id: number, change: (w: Workout) => Workout): Promise<Workout> {
  return db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(id);
    if (!w) throw new Error('Workout not found');
    const next = withIds(change(w));
    await db.workouts.put(next);
    return next;
  });
}

export async function saveWorkout(w: Workout): Promise<void> {
  if (w.id === undefined) throw new Error('Workout has no id');
  await db.workouts.put(withIds(w));
}

/** Appends sets to the exercise's entry (the last one, if it already appears), or adds a new entry. */
export async function addSets(workoutId: number, exerciseId: string, sets: LoggedSet[]): Promise<Workout> {
  return db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(workoutId);
    if (!w) throw new Error('Workout not found');
    const entries = [...w.entries];
    const last = entries.length > 0 ? entries[entries.length - 1] : undefined;
    if (last && last.exerciseId === exerciseId) {
      entries[entries.length - 1] = { ...last, sets: [...last.sets, ...sets] };
    } else {
      entries.push({ exerciseId, sets: [...sets] });
    }
    const next = withIds({ ...w, entries });
    await db.workouts.put(next);
    return next;
  });
}

export async function finishWorkout(id: number): Promise<void> {
  const w = await db.workouts.get(id);
  if (!w) return;
  // An empty workout is not worth keeping.
  if (w.entries.every((e) => e.sets.length === 0)) {
    await db.workouts.delete(id);
    return;
  }
  await db.workouts.put(withIds({ ...w, status: 'done', finishedAt: Date.now(), entries: w.entries.filter((e) => e.sets.length > 0) }));
}

export async function deleteWorkout(id: number): Promise<void> {
  await db.workouts.delete(id);
}

export async function finishedWorkouts(): Promise<Workout[]> {
  const all = await db.workouts.where('status').equals('done').toArray();
  return all.sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt - a.startedAt));
}

/** Finished workouts with this exercise that happened before `ref` (all of them if no ref). */
export async function earlierWorkoutsWith(exerciseId: string, ref?: Pick<Workout, 'id' | 'date' | 'startedAt'>): Promise<Workout[]> {
  const candidates = await db.workouts.where('exerciseIds').equals(exerciseId).toArray();
  return candidates.filter((w) => w.status === 'done' && (!ref || (w.id !== ref.id && isBefore(w, ref))));
}

/**
 * The most recent finished session with this exercise before `ref`.
 * Passing a number keeps the old meaning: any finished session except that workout.
 */
export async function lastPerformance(exerciseId: string, ref?: number | Pick<Workout, 'id' | 'date' | 'startedAt'>): Promise<{ date: string; sets: LoggedSet[] } | undefined> {
  const done = (typeof ref === 'object'
    ? await earlierWorkoutsWith(exerciseId, ref)
    : (await earlierWorkoutsWith(exerciseId)).filter((w) => w.id !== ref))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt - a.startedAt));
  const w = done[0];
  if (!w) return undefined;
  const sets = w.entries.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets);
  return { date: w.date, sets };
}

// ---------- restrictions ----------

export async function listRestrictions(): Promise<Restriction[]> {
  return db.restrictions.toArray();
}

export async function addRestriction(r: Omit<Restriction, 'id' | 'createdAt'>): Promise<Restriction> {
  if (r.scope === 'exercise' && !r.exerciseId) throw new Error('Pick the exercise');
  const row: Restriction = { ...r, ...(r.note?.trim() ? { note: r.note.trim() } : { note: undefined }), createdAt: Date.now() };
  if (r.scope !== 'exercise') delete row.exerciseId;
  // One restriction per target: a new one replaces the old.
  const same = (await db.restrictions.toArray()).filter((x) => x.scope === row.scope && x.exerciseId === row.exerciseId);
  await db.restrictions.bulkDelete(same.map((x) => x.id!));
  row.id = await db.restrictions.add(row);
  return row;
}

export async function removeRestriction(id: number): Promise<void> {
  await db.restrictions.delete(id);
}

// ---------- templates ----------

/** The user's templates, with defaults for any session they haven't edited. */
export async function getTemplates(): Promise<Template[]> {
  const saved = new Map((await db.templates.toArray()).map((t) => [t.sessionType, t]));
  return DEFAULT_TEMPLATES.map((d) => saved.get(d.sessionType) ?? d);
}

export async function saveTemplate(t: Template): Promise<void> {
  for (const i of t.items) {
    if (!(i.sets >= 1 && i.sets <= 10 && i.repLow >= 1 && i.repHigh >= i.repLow && i.repHigh <= 50)) throw new Error('Check sets and reps');
  }
  await db.templates.put(t);
}

export async function resetTemplate(sessionType: Template['sessionType']): Promise<void> {
  await db.templates.delete(sessionType);
}

// ---------- backup ----------

export interface Backup {
  app: 'gym-coach';
  version: 1;
  exportedAt: string;
  customExercises: Exercise[];
  workouts: Workout[];
  /** Added in Phase 3; older files have none. */
  restrictions?: Restriction[];
  /** Added in Phase 4; only templates the user edited. */
  templates?: Template[];
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'gym-coach',
    version: 1,
    exportedAt: new Date().toISOString(),
    customExercises: await db.customExercises.toArray(),
    workouts: await db.workouts.toArray(),
    restrictions: await db.restrictions.toArray(),
    templates: await db.templates.toArray(),
  };
}

function fail(msg: string): never {
  throw new Error(`Not a valid Gym Coach backup: ${msg}`);
}

function checkSet(s: unknown): LoggedSet {
  const o = s as LoggedSet;
  if (typeof o?.weight !== 'number' || typeof o?.reps !== 'number' || o.weight < 0 || o.reps < 1) fail('bad set');
  return { weight: o.weight, reps: o.reps };
}

export function validateBackup(data: unknown): Backup {
  const b = data as Backup;
  if (!b || b.app !== 'gym-coach') fail('wrong file');
  if (b.version !== 1) fail(`version ${String(b.version)} is not supported`);
  if (!Array.isArray(b.workouts) || !Array.isArray(b.customExercises)) fail('missing data');
  const customExercises = b.customExercises.map((e) => {
    if (typeof e?.id !== 'string' || typeof e?.name !== 'string' || !Array.isArray(e.muscles)) fail('bad exercise');
    return { ...e, muscles: e.muscles.filter((m) => MUSCLES.includes(m)), aliases: Array.isArray(e.aliases) ? e.aliases : [], custom: true };
  });
  const workouts = b.workouts.map((w) => {
    if (typeof w?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(w.date)) fail('bad date');
    if (!SESSION_TYPES.includes(w.sessionType)) fail('bad session type');
    if (!Array.isArray(w.entries)) fail('bad entries');
    const entries: Entry[] = w.entries.map((e) => {
      if (typeof e?.exerciseId !== 'string' || !Array.isArray(e.sets)) fail('bad entry');
      return { exerciseId: e.exerciseId, sets: e.sets.map(checkSet), ...(e.note ? { note: String(e.note) } : {}) };
    });
    return withIds({
      ...(typeof w.id === 'number' ? { id: w.id } : {}),
      date: w.date,
      sessionType: w.sessionType,
      entries,
      exerciseIds: [],
      status: w.status === 'active' ? 'active' : 'done',
      startedAt: typeof w.startedAt === 'number' ? w.startedAt : Date.parse(w.date),
      ...(typeof w.finishedAt === 'number' ? { finishedAt: w.finishedAt } : {}),
      ...(w.note ? { note: String(w.note) } : {}),
      ...(Array.isArray(w.plan) ? { plan: w.plan.filter((i) => typeof i?.exerciseId === 'string') } : {}),
    } as Workout);
  });
  let restrictions: Restriction[] | undefined;
  if (b.restrictions !== undefined) {
    if (!Array.isArray(b.restrictions)) fail('bad restrictions');
    restrictions = b.restrictions.map((r) => {
      if (!['lower', 'upper', 'exercise'].includes(r?.scope) || !['paused', 'light'].includes(r?.mode)) fail('bad restriction');
      if (r.scope === 'exercise' && typeof r.exerciseId !== 'string') fail('bad restriction');
      return {
        scope: r.scope, mode: r.mode,
        ...(r.scope === 'exercise' ? { exerciseId: r.exerciseId } : {}),
        ...(r.note ? { note: String(r.note) } : {}),
        createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
      };
    });
  }
  let templates: Template[] | undefined;
  if (b.templates !== undefined) {
    if (!Array.isArray(b.templates)) fail('bad templates');
    templates = b.templates.map((t) => {
      if (!['Upper A', 'Upper B', 'Lower A', 'Lower B'].includes(t?.sessionType) || !Array.isArray(t.items)) fail('bad template');
      return {
        sessionType: t.sessionType,
        items: t.items.map((i) => {
          if (typeof i?.exerciseId !== 'string' || ![i.sets, i.repLow, i.repHigh].every((n) => typeof n === 'number')) fail('bad template item');
          return { exerciseId: i.exerciseId, sets: i.sets, repLow: i.repLow, repHigh: i.repHigh };
        }),
      };
    });
  }
  return { ...b, customExercises, workouts, restrictions, templates };
}

/**
 * Replaces the workouts and custom exercises on this phone with the backup's contents.
 * Restrictions are replaced only if the file has them (older files and the chat-history file don't).
 */
export async function importBackup(data: unknown): Promise<{ workouts: number; customExercises: number }> {
  const b = validateBackup(data);
  await db.transaction('rw', [db.workouts, db.customExercises, db.restrictions, db.templates], async () => {
    await db.workouts.clear();
    await db.customExercises.clear();
    await db.customExercises.bulkAdd(b.customExercises);
    await db.workouts.bulkAdd(b.workouts);
    if (b.restrictions) {
      await db.restrictions.clear();
      await db.restrictions.bulkAdd(b.restrictions);
    }
    if (b.templates) {
      await db.templates.clear();
      await db.templates.bulkPut(b.templates);
    }
  });
  return { workouts: b.workouts.length, customExercises: b.customExercises.length };
}

/** Asks the browser not to evict our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
