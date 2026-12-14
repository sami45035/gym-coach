import { describe, expect, it } from 'vitest';
import { parseLine } from './parse';
import { matchExercise, searchExercises } from './match';
import { BUILT_IN_EXERCISES } from './library';

describe('parseLine', () => {
  it('reads name and comma-separated sets', () => {
    expect(parseLine('bench 60x8, 60x8, 65x6')).toEqual({
      exerciseQuery: 'bench',
      sets: [{ weight: 60, reps: 8 }, { weight: 60, reps: 8 }, { weight: 65, reps: 6 }],
      errors: [],
    });
  });

  it('expands weight x reps x sets', () => {
    expect(parseLine('60x8x3').sets).toEqual([
      { weight: 60, reps: 8 }, { weight: 60, reps: 8 }, { weight: 60, reps: 8 },
    ]);
  });

  it('repeats the previous weight for bare numbers', () => {
    expect(parseLine('lat pulldown 40x12, 10, 8').sets).toEqual([
      { weight: 40, reps: 12 }, { weight: 40, reps: 10 }, { weight: 40, reps: 8 },
    ]);
  });

  it('accepts decimals, kg, ×, * and spaces', () => {
    const r = parseLine('Incline DB 12.5kg × 10, 15 kg * 8, 15 x 8');
    expect(r.exerciseQuery).toBe('incline db');
    expect(r.sets).toEqual([{ weight: 12.5, reps: 10 }, { weight: 15, reps: 8 }, { weight: 15, reps: 8 }]);
    expect(r.errors).toEqual([]);
  });

  it('handles bodyweight', () => {
    expect(parseLine('leg raises bw x12, x10').sets).toEqual([{ weight: 0, reps: 12 }, { weight: 0, reps: 10 }]);
    expect(parseLine('bwx15').sets).toEqual([{ weight: 0, reps: 15 }]);
  });

  it('leaves weight null for a bare first number', () => {
    expect(parseLine('pushup 20, 15').sets).toEqual([{ weight: null, reps: 20 }, { weight: null, reps: 15 }]);
  });

  it('works with sets only (exercise already chosen)', () => {
    const r = parseLine('130x10 130x10');
    expect(r.exerciseQuery).toBe('');
    expect(r.sets).toHaveLength(2);
  });

  it('reports bad tokens and out-of-range values without dropping good sets', () => {
    const r = parseLine('bench 60x8, 60y8, 900x5, 60x8x20, 0x0');
    expect(r.sets).toEqual([{ weight: 60, reps: 8 }]);
    expect(r.errors).toHaveLength(4);
  });

  it('returns no sets for an empty line', () => {
    expect(parseLine('   ')).toEqual({ exerciseQuery: '', sets: [], errors: [] });
  });
});

describe('exercise matching', () => {
  const lib = BUILT_IN_EXERCISES;
  it.each([
    ['bench', 'bench-press'],
    ['incline db', 'incline-db-press'],
    ['lat', 'lat-pulldown'],
    ['pulldown', 'lat-pulldown'],
    ['goblet', 'goblet-squat'],
    ['leg press', 'leg-press'],
    ['rdl', 'rdl'],
    ['sl rdl', 'single-leg-rdl'],
    ['pec deck', 'pec-deck'],
    ['leg raises', 'lying-leg-raise'],
    ['tricep pushdown', 'triceps-pushdown'],
    ['chest supported row', 'chest-supported-row'],
    ['glute bridge', 'glute-bridge'],
    ['hip thrust', 'hip-thrust'],
  ])('"%s" -> %s', (q, id) => {
    expect(matchExercise(q, lib)?.id).toBe(id);
  });

  it('returns nothing for unknown text', () => {
    expect(matchExercise('zzz', lib)).toBeUndefined();
    expect(searchExercises('', lib)).toEqual([]);
  });

  it('library ids and aliases are unique', () => {
    const ids = lib.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const labels = lib.flatMap((e) => [e.name, ...e.aliases].map((s) => s.toLowerCase()));
    const dupes = labels.filter((l, i) => labels.indexOf(l) !== i);
    expect(dupes).toEqual([]);
  });
});
