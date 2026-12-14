import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addCustomExercise, addSets, allExercises, db, deleteWorkout, exportBackup, finishWorkout,
  finishedWorkouts, getActiveWorkout, importBackup, lastPerformance, startWorkout,
} from './db';

beforeEach(async () => {
  await db.workouts.clear();
  await db.customExercises.clear();
  await db.restrictions.clear();
});

describe('workouts', () => {
  it('starts one active workout at a time and keeps it across reloads', async () => {
    const a = await startWorkout('Upper A', '2026-12-15');
    const b = await startWorkout('Lower A', '2026-12-15');
    expect(b.id).toBe(a.id);
    expect((await getActiveWorkout())?.sessionType).toBe('Upper A');
  });

  it('appends sets to the current exercise and starts a new entry for another', async () => {
    const w = await startWorkout('Upper A', '2026-12-15');
    await addSets(w.id!, 'incline-db-press', [{ weight: 15, reps: 12 }]);
    await addSets(w.id!, 'incline-db-press', [{ weight: 15, reps: 10 }]);
    const after = await addSets(w.id!, 'lat-pulldown', [{ weight: 40, reps: 12 }]);
    expect(after.entries).toHaveLength(2);
    expect(after.entries[0].sets).toHaveLength(2);
    expect(after.exerciseIds).toEqual(['incline-db-press', 'lat-pulldown']);
  });

  it('finishing drops empty entries, and an empty workout is deleted', async () => {
    const w = await startWorkout('Upper A');
    await finishWorkout(w.id!);
    expect(await db.workouts.count()).toBe(0);

    const w2 = await startWorkout('Upper B');
    await addSets(w2.id!, 'pec-deck', [{ weight: 25, reps: 12 }]);
    await finishWorkout(w2.id!);
    const done = await finishedWorkouts();
    expect(done).toHaveLength(1);
    expect(done[0].status).toBe('done');
    expect(await getActiveWorkout()).toBeUndefined();
  });

  it('finds last time for an exercise, newest first, skipping the current workout', async () => {
    for (const [date, weight] of [['2026-12-01', 12.5], ['2026-12-07', 15]] as const) {
      const w = await startWorkout('Upper A', date);
      await addSets(w.id!, 'incline-db-press', [{ weight, reps: 12 }]);
      await finishWorkout(w.id!);
    }
    const current = await startWorkout('Upper A', '2026-12-15');
    await addSets(current.id!, 'incline-db-press', [{ weight: 17.5, reps: 8 }]);
    const last = await lastPerformance('incline-db-press', current.id);
    expect(last).toEqual({ date: '2026-12-07', sets: [{ weight: 15, reps: 12 }] });
    expect(await lastPerformance('leg-press')).toBeUndefined();
  });

  it('deletes a workout', async () => {
    const w = await startWorkout('Lower A');
    await addSets(w.id!, 'leg-press', [{ weight: 130, reps: 10 }]);
    await finishWorkout(w.id!);
    await deleteWorkout(w.id!);
    expect(await finishedWorkouts()).toEqual([]);
  });
});

describe('custom exercises', () => {
  it('adds with a unique id and shows up in the library', async () => {
    const a = await addCustomExercise({ name: 'Landmine Press', muscles: ['shoulders'] });
    const b = await addCustomExercise({ name: 'Landmine Press', muscles: ['shoulders'] });
    expect(a.id).toBe('custom-landmine-press');
    expect(b.id).toBe('custom-landmine-press-2');
    expect((await allExercises()).some((e) => e.id === a.id)).toBe(true);
  });

  it('rejects an empty name', async () => {
    await expect(addCustomExercise({ name: '  ', muscles: [] })).rejects.toThrow();
  });
});

describe('backup', () => {
  it('round-trips through JSON and replaces existing data', async () => {
    await addCustomExercise({ name: 'Landmine Press', muscles: ['shoulders'] });
    const w = await startWorkout('Upper A', '2026-12-15');
    await addSets(w.id!, 'custom-landmine-press', [{ weight: 20, reps: 10 }]);
    await finishWorkout(w.id!);
    const file = JSON.parse(JSON.stringify(await exportBackup()));

    await db.workouts.clear();
    await startWorkout('Lower B', '2026-12-16'); // will be replaced
    const counts = await importBackup(file);
    expect(counts).toEqual({ workouts: 1, customExercises: 1 });
    const done = await finishedWorkouts();
    expect(done[0].entries[0]).toEqual({ exerciseId: 'custom-landmine-press', sets: [{ weight: 20, reps: 10 }] });
    expect(await getActiveWorkout()).toBeUndefined();
  });

  it('refuses files that are not backups, leaving data untouched', async () => {
    const w = await startWorkout('Upper A');
    await addSets(w.id!, 'pec-deck', [{ weight: 25, reps: 12 }]);
    await expect(importBackup({ hello: 1 })).rejects.toThrow(/Not a valid/);
    await expect(importBackup({ app: 'gym-coach', version: 1, customExercises: [], workouts: [{ date: 'x', sessionType: 'Upper A', entries: [] }] })).rejects.toThrow(/bad date/);
    expect(await db.workouts.count()).toBe(1);
  });
});

describe('past workouts', () => {
  it('creates a finished workout for an earlier date and orders "last time" by date', async () => {
    const { createPastWorkout, deleteIfEmpty } = await import('./db');
    const mid = await createPastWorkout('Upper A', '2026-12-07');
    await addSets(mid.id!, 'incline-db-press', [{ weight: 15, reps: 12 }]);
    const old = await createPastWorkout('Upper A', '2026-12-01');
    await addSets(old.id!, 'incline-db-press', [{ weight: 12.5, reps: 12 }]);
    expect((await db.workouts.get(mid.id!))?.status).toBe('done');

    // Seen from the 7 Dec workout, "last time" is 1 Dec, not anything later.
    expect((await lastPerformance('incline-db-press', mid))?.date).toBe('2026-12-01');
    // From a workout today, it is 7 Dec.
    const now = await startWorkout('Upper A');
    expect((await lastPerformance('incline-db-press', now))?.date).toBe('2026-12-07');

    const empty = await createPastWorkout('Lower A', '2026-12-02');
    await deleteIfEmpty(empty.id!);
    await deleteIfEmpty(mid.id!);
    expect(await db.workouts.get(empty.id!)).toBeUndefined();
    expect(await db.workouts.get(mid.id!)).toBeDefined();
  });

  it('refuses future dates', async () => {
    const { createPastWorkout } = await import('./db');
    await expect(createPastWorkout('Upper A', '2999-01-01')).rejects.toThrow(/future/);
  });
});

describe('concurrent changes', () => {
  it('quick successive changes all survive', async () => {
    const { mutateWorkout } = await import('./db');
    const w = await startWorkout('Upper A');
    await Promise.all([
      mutateWorkout(w.id!, (x) => ({ ...x, entries: [...x.entries, { exerciseId: 'incline-db-press', sets: [{ weight: 10, reps: 12 }] }] })),
      mutateWorkout(w.id!, (x) => ({ ...x, entries: [...x.entries, { exerciseId: 'triceps-pushdown', sets: [{ weight: 30, reps: 12 }] }] })),
    ]);
    expect((await db.workouts.get(w.id!))?.exerciseIds.sort()).toEqual(['incline-db-press', 'triceps-pushdown']);
  });
});

describe('restrictions', () => {
  it('keeps one restriction per target and round-trips through backup', async () => {
    const { addRestriction, listRestrictions, removeRestriction } = await import('./db');
    await addRestriction({ scope: 'lower', mode: 'light', note: 'test note' });
    await addRestriction({ scope: 'lower', mode: 'paused' }); // replaces the first
    await addRestriction({ scope: 'exercise', exerciseId: 'leg-press', mode: 'paused' });
    let rs = await listRestrictions();
    expect(rs.map((r) => `${r.scope}:${r.mode}`).sort()).toEqual(['exercise:paused', 'lower:paused']);
    await expect(addRestriction({ scope: 'exercise', mode: 'paused' })).rejects.toThrow();

    const file = JSON.parse(JSON.stringify(await exportBackup()));
    await removeRestriction(rs[0].id!);
    await importBackup(file);
    rs = await listRestrictions();
    expect(rs).toHaveLength(2);

    // A file without restrictions (e.g. the chat-history file) leaves them alone.
    await importBackup({ app: 'gym-coach', version: 1, customExercises: [], workouts: [] });
    expect(await listRestrictions()).toHaveLength(2);
  });
});
