import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { allExercises, db, deleteWorkout, earlierWorkoutsWith, finishWorkout, lastPerformance, listRestrictions, mutateWorkout } from '../lib/db';
import { restrictionFor } from '../lib/coach';
import { personalRecords, recordsFrom, sessionsFor, type PrKind } from '../lib/stats';
import { parseLine } from '../lib/parse';
import { matchExercise, searchExercises } from '../lib/match';
import { formatDate, formatSet, formatSets } from '../lib/format';
import type { Entry, Exercise, LoggedSet, PlannedItem, SessionType, Workout } from '../lib/types';
import { targetText } from '../screens/PlanScreen';
import { SESSION_TYPES } from '../lib/types';
import { useRestTimer } from './RestTimer';
import { CustomExerciseForm } from './CustomExerciseForm';

const SESSION_CAP_EXERCISES = 6;
const SESSION_CAP_MINUTES = 60;

interface Props {
  workoutId: number;
  /** Called after the workout is finished or deleted. */
  onClose?: () => void;
}

export function WorkoutEditor({ workoutId, onClose }: Props) {
  const workout = useLiveQuery(() => db.workouts.get(workoutId), [workoutId]);
  const library = useLiveQuery(allExercises, []) ?? [];
  const byId = useMemo(() => new Map(library.map((e) => [e.id, e])), [library]);
  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [newExerciseName, setNewExerciseName] = useState<string | null>(null);
  const rest = useRestTimer();

  if (!workout) return null;
  const isActive = workout.status === 'active';
  // Default: the first exercise with nothing logged yet (the next one in a planned session), else the last one.
  const firstEmpty = workout.entries.findIndex((e) => e.sets.length === 0);
  const current = selected !== null && selected < workout.entries.length ? selected : firstEmpty !== -1 ? firstEmpty : workout.entries.length - 1;

  /**
   * Every change reads the latest saved workout inside one transaction, so quick
   * successive adds can't overwrite each other (they did when built from the render-time copy).
   */
  async function update(change: (w: Workout) => Partial<Workout>) {
    await mutateWorkout(workoutId, (w) => ({ ...w, ...change(w) }));
  }

  /** Adds sets to `exerciseId`: the selected entry if it matches, else the last entry if it matches, else a new entry. */
  async function addTo(ex: Exercise, sets: LoggedSet[]) {
    const wanted = current;
    let idx = -1;
    await update((w) => {
      const entries = [...w.entries];
      idx = -1;
      if (wanted >= 0 && entries[wanted]?.exerciseId === ex.id) idx = wanted;
      else if (entries.length > 0 && entries[entries.length - 1].exerciseId === ex.id) idx = entries.length - 1;
      if (idx === -1) {
        entries.push({ exerciseId: ex.id, sets: [...sets] });
        idx = entries.length - 1;
      } else {
        entries[idx] = { ...entries[idx], sets: [...entries[idx].sets, ...sets] };
      }
      return { entries };
    });
    setSelected(idx);
    if (sets.length > 0 && isActive) rest.start();
  }

  /** `forced` = an exercise just created for this line's name. */
  async function submit(forced?: Exercise) {
    setMessage(null);
    const parsed = parseLine(text);
    if (!parsed.exerciseQuery && parsed.sets.length === 0) return;
    // Save nothing from a line with a mistake: a half-read line can put sets on the wrong exercise.
    if (parsed.errors.length > 0) {
      setMessage(`${parsed.errors.join(' · ')}. Nothing saved; fix the line and press Add.`);
      return;
    }

    let ex: Exercise | undefined;
    if (forced) {
      ex = forced;
    } else if (parsed.exerciseQuery) {
      ex = matchExercise(parsed.exerciseQuery, library);
      if (!ex) {
        setNewExerciseName(parsed.exerciseQuery);
        return;
      }
    } else {
      const entry = workout!.entries[current];
      ex = entry ? byId.get(entry.exerciseId) : undefined;
      if (!ex) {
        setMessage('Type the exercise first, e.g. “bench 60x8, 60x8”.');
        return;
      }
    }

    const entry = workout!.entries[current];
    let prevWeight: number | null = entry?.exerciseId === ex.id && entry.sets.length > 0 ? entry.sets[entry.sets.length - 1].weight : null;
    const sets: LoggedSet[] = [];
    for (const s of parsed.sets) {
      const weight = s.weight ?? prevWeight ?? (ex.bodyweight ? 0 : null);
      if (weight === null) {
        setMessage(`Add the weight for ${ex.name}, e.g. 20x${s.reps}.`);
        return;
      }
      sets.push({ weight, reps: s.reps });
      prevWeight = weight;
    }
    // Clear before saving, so anything typed while the save runs is kept.
    setText('');
    await addTo(ex, sets);
  }

  const parsed = text.trim() ? parseLine(text) : null;
  const suggestions = parsed?.exerciseQuery && parsed.sets.length === 0 ? searchExercises(parsed.exerciseQuery, library, 5) : [];
  const previewEx = parsed?.exerciseQuery ? matchExercise(parsed.exerciseQuery, library) : byId.get(workout.entries[current]?.exerciseId ?? '');

  const exerciseCount = new Set(workout.entries.map((e) => e.exerciseId)).size;
  const minutes = isActive ? Math.floor((Date.now() - workout.startedAt) / 60000) : null;

  return (
    <div className="workout">
      <div className="workout-head">
        <select
          aria-label="Session type"
          value={workout.sessionType}
          onChange={(e) => void update(() => ({ sessionType: e.target.value as SessionType }))}
        >
          {SESSION_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        {isActive ? (
          <span className="muted">{formatDate(workout.date)}</span>
        ) : (
          <input
            type="date"
            aria-label="Date"
            value={workout.date}
            onChange={(e) => e.target.value && void update(() => ({ date: e.target.value }))}
          />
        )}
        <span className={`pill ${exerciseCount > SESSION_CAP_EXERCISES ? 'warn' : ''}`} title={`Your cap is ${SESSION_CAP_EXERCISES} exercises`}>
          {exerciseCount}/{SESSION_CAP_EXERCISES} ex
        </span>
        {minutes !== null && <ElapsedPill startedAt={workout.startedAt} />}
      </div>

      {workout.note && <p className="workout-note small">{workout.note}</p>}

      {workout.entries.length === 0 && (
        <p className="hint">Type an exercise and your sets below, like <b>incline db 15x12, 15x12</b>, or just the name to pick it first.</p>
      )}

      {workout.entries.map((entry, i) => (
        <ExerciseCard
          key={`${i}-${entry.exerciseId}`}
          entry={entry}
          exercise={byId.get(entry.exerciseId)}
          planned={workout.plan?.find((p) => p.exerciseId === entry.exerciseId)}
          when={{ id: workout.id!, date: workout.date, startedAt: workout.startedAt }}
          isSelected={i === current}
          onSelect={() => setSelected(i)}
          onChange={(next) => {
            void update((w) => {
              const entries = [...w.entries];
              if (next === null) entries.splice(i, 1);
              else entries[i] = next;
              return { entries };
            });
            if (next === null) setSelected(null);
          }}
          onAddSet={(set) => { const ex = byId.get(entry.exerciseId); if (ex) { setSelected(i); void addToEntry(i, set); } }}
        />
      ))}

      <div className="quick-entry">
        {parsed && previewEx && parsed.sets.length > 0 && (
          <div className="preview">{previewEx.name}: {formatSets(parsed.sets.map((s) => ({ weight: s.weight ?? 0, reps: s.reps })), previewEx)}</div>
        )}
        {parsed && parsed.exerciseQuery && !previewEx && (
          <div className="preview warn">No exercise matches “{parsed.exerciseQuery}”. Press Add to create it.</div>
        )}
        {suggestions.length > 0 && (
          <div className="suggestions">
            {suggestions.map((s) => (
              <button key={s.id} onClick={() => { void addTo(s, []); setText(''); }}>{s.name}</button>
            ))}
          </div>
        )}
        {message && <div className="preview warn" role="alert">{message}</div>}
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <input
            aria-label="Quick entry"
            placeholder={workout.entries.length ? 'e.g. 15x12, 15x10 or lat 40x12' : 'e.g. incline db 15x12, 15x12'}
            value={text}
            onChange={(e) => { setText(e.target.value); setMessage(null); }}
            autoCapitalize="none"
            autoComplete="off"
            enterKeyHint="done"
          />
          <button type="submit" className="primary">Add</button>
        </form>
      </div>

      <div className="workout-actions">
        {isActive ? (
          <button
            className="primary wide"
            onClick={async () => {
              const empty = workout.entries.every((e) => e.sets.length === 0);
              if (!confirm(empty ? 'Nothing logged yet. Discard this workout?' : 'Finish this workout?')) return;
              await finishWorkout(workout.id!);
              onClose?.();
            }}
          >
            Finish workout
          </button>
        ) : (
          <button
            className="danger wide"
            onClick={async () => {
              if (!confirm(`Delete the ${workout.sessionType} workout of ${formatDate(workout.date)}? This can't be undone.`)) return;
              await deleteWorkout(workout.id!);
              onClose?.();
            }}
          >
            Delete workout
          </button>
        )}
      </div>

      {newExerciseName !== null && (
        <CustomExerciseForm
          initialName={newExerciseName}
          onCancel={() => setNewExerciseName(null)}
          onCreated={(ex) => { setNewExerciseName(null); void submit(ex); }}
        />
      )}
    </div>
  );

  async function addToEntry(i: number, set: LoggedSet) {
    await update((w) => {
      const entries = [...w.entries];
      entries[i] = { ...entries[i], sets: [...entries[i].sets, set] };
      return { entries };
    });
    if (isActive) rest.start();
  }
}

function ElapsedPill({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const minutes = Math.floor((now - startedAt) / 60000);
  return <span className={`pill ${minutes > SESSION_CAP_MINUTES ? 'warn' : ''}`}>{minutes} min</span>;
}

interface CardProps {
  entry: Entry;
  exercise?: Exercise;
  /** This exercise's target, when the workout was started from the plan. */
  planned?: PlannedItem;
  when: Pick<Workout, 'id' | 'date' | 'startedAt'>;
  isSelected: boolean;
  onSelect: () => void;
  onChange: (next: Entry | null) => void;
  onAddSet: (set: LoggedSet) => void;
}

function ExerciseCard({ entry, exercise, planned, when, isSelected, onSelect, onChange, onAddSet }: CardProps) {
  // undefined while loading, null when there is no earlier session.
  const deps = [entry.exerciseId, when.id, when.date, when.startedAt];
  const last = useLiveQuery(async () => (await lastPerformance(entry.exerciseId, when)) ?? null, deps);
  // Best results from every earlier session, to spot personal records in this one.
  const earlier = useLiveQuery(async () => recordsFrom(sessionsFor(entry.exerciseId, await earlierWorkoutsWith(entry.exerciseId, when), exercise)), [...deps, exercise]);
  const prs = earlier ? personalRecords(entry.sets, earlier, exercise) : new Map<number, PrKind[]>();
  const restriction = restrictionFor(exercise, useLiveQuery(listRestrictions, []) ?? []);
  const [editing, setEditing] = useState<number | null>(null);
  const name = exercise?.name ?? entry.exerciseId;

  return (
    <section className={`card ${isSelected ? 'selected' : ''}`} onClick={onSelect}>
      <div className="card-head">
        <h2>{name}{restriction && <span className={`tag ${restriction.mode}`} title={restriction.note ?? ''}>{restriction.mode === 'paused' ? 'Paused' : 'Light only'}</span>}</h2>
        <button
          className="link danger-text"
          onClick={(e) => { e.stopPropagation(); if (confirm(`Remove ${name} from this workout?`)) onChange(null); }}
        >
          Remove
        </button>
      </div>
      <p className="muted small">
        {last ? <>Last time ({formatDate(last.date)}): {formatSets(last.sets, exercise)}</> : 'First time logging this'}
        {exercise?.perHand ? ' · kg per hand' : ''}
      </p>
      {planned && (
        <p className="small plan-line">
          Plan: {targetText(planned, exercise)} · {Math.min(entry.sets.length, planned.sets)}/{planned.sets} sets
          {planned.status === 'up' && <span className="tag up">↑ Go up</span>}
          {planned.status === 'deload' && <span className="tag deload">↓ Lighter</span>}
        </p>
      )}
      <div className="sets">
        {entry.sets.map((s, j) => (
          <button key={j} className="chip" onClick={(e) => { e.stopPropagation(); setEditing(j); }}>
            <span className="chip-n">{j + 1}</span>{formatSet(s, exercise)}
            {prs.has(j) && <span className="pr" title={prTitle(prs.get(j)!)}>PR</span>}
          </button>
        ))}
      </div>
      {editing !== null && entry.sets[editing] && (
        <SetEditor
          set={entry.sets[editing]}
          onCancel={() => setEditing(null)}
          onSave={(s) => {
            const sets = [...entry.sets];
            if (s === null) sets.splice(editing, 1);
            else sets[editing] = s;
            onChange({ ...entry, sets });
            setEditing(null);
          }}
        />
      )}
      {isSelected && editing === null && last !== undefined && (
        <Stepper
          key={entry.exerciseId}
          initial={entry.sets[entry.sets.length - 1] ?? fromPlan(planned, last?.sets) ?? last?.sets[0] ?? { weight: exercise?.bodyweight ? 0 : 20, reps: 10 }}
          onAdd={onAddSet}
        />
      )}
    </section>
  );
}

function Stepper({ initial, onAdd }: { initial: LoggedSet; onAdd: (s: LoggedSet) => void }) {
  const [weight, setWeight] = useState(initial.weight);
  const [reps, setReps] = useState(initial.reps);
  return (
    <div className="stepper" onClick={(e) => e.stopPropagation()}>
      <div className="step">
        <button aria-label="Less weight" onClick={() => setWeight((w) => Math.max(0, +(w - 2.5).toFixed(2)))}>−</button>
        <span><b>{weight === 0 ? 'BW' : weight}</b> kg</span>
        <button aria-label="More weight" onClick={() => setWeight((w) => +(w + 2.5).toFixed(2))}>+</button>
      </div>
      <div className="step">
        <button aria-label="Fewer reps" onClick={() => setReps((r) => Math.max(1, r - 1))}>−</button>
        <span><b>{reps}</b> reps</span>
        <button aria-label="More reps" onClick={() => setReps((r) => r + 1)}>+</button>
      </div>
      <button className="primary" onClick={() => onAdd({ weight, reps })}>Add set</button>
    </div>
  );
}

function SetEditor({ set, onSave, onCancel }: { set: LoggedSet; onSave: (s: LoggedSet | null) => void; onCancel: () => void }) {
  const [weight, setWeight] = useState(String(set.weight));
  const [reps, setReps] = useState(String(set.reps));
  const w = Number(weight);
  const r = Number(reps);
  const valid = weight.trim() !== '' && Number.isFinite(w) && w >= 0 && w <= 500 && Number.isInteger(r) && r >= 1 && r <= 1000;
  return (
    <div className="set-editor" onClick={(e) => e.stopPropagation()}>
      <label>kg <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} aria-label="Weight in kg" /></label>
      <label>reps <input inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} aria-label="Reps" /></label>
      <button className="primary" disabled={!valid} onClick={() => onSave({ weight: w, reps: r })}>Save</button>
      <button className="danger" onClick={() => onSave(null)}>Delete</button>
      <button onClick={onCancel}>Cancel</button>
    </div>
  );
}

function prTitle(kinds: PrKind[]): string {
  return kinds.map((k) => (k === 'best' ? 'Best set ever (estimated 1-rep max, or reps at bodyweight)' : 'Heaviest weight ever')).join(' · ');
}

/** Stepper start from the plan: the target weight, with last time's reps at that weight, else the bottom of the range. */
function fromPlan(planned: PlannedItem | undefined, lastSets: LoggedSet[] | undefined): LoggedSet | undefined {
  if (!planned || planned.targetWeight === null) return undefined;
  const same = lastSets?.find((s) => s.weight === planned.targetWeight);
  return { weight: planned.targetWeight, reps: same ? Math.min(same.reps, planned.repHigh) : planned.repLow };
}
