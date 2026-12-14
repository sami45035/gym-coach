import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { allExercises, createPastWorkout, deleteIfEmpty, finishedWorkouts, localDate } from '../lib/db';
import { addDays, recordsFrom, sessionsFor } from '../lib/stats';
import { formatDate } from '../lib/format';
import { SESSION_TYPES, type SessionType } from '../lib/types';
import { WorkoutEditor } from '../components/WorkoutEditor';
import { ExerciseDetail } from './ExerciseDetail';
import { MusclesView } from './MusclesView';

type View = 'workouts' | 'exercises' | 'muscles';

export function HistoryScreen() {
  const [view, setView] = useState<View>('workouts');
  const [openWorkout, setOpenWorkout] = useState<number | null>(null);
  const [openExercise, setOpenExercise] = useState<string | null>(null);

  if (openWorkout !== null) {
    const close = () => { void deleteIfEmpty(openWorkout); setOpenWorkout(null); };
    return (
      <div>
        <button className="link back" onClick={close}>← All workouts</button>
        <WorkoutEditor workoutId={openWorkout} onClose={() => setOpenWorkout(null)} />
      </div>
    );
  }
  if (openExercise !== null) return <ExerciseDetail exerciseId={openExercise} onBack={() => setOpenExercise(null)} />;

  return (
    <div>
      <div className="segmented" role="tablist">
        {(['workouts', 'exercises', 'muscles'] as View[]).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
            {v[0].toUpperCase() + v.slice(1)}
          </button>
        ))}
      </div>
      {view === 'workouts' && <WorkoutList onOpen={setOpenWorkout} />}
      {view === 'exercises' && <ExerciseList onOpen={setOpenExercise} />}
      {view === 'muscles' && <MusclesView />}
    </div>
  );
}

function WorkoutList({ onOpen }: { onOpen: (id: number) => void }) {
  const workouts = useLiveQuery(finishedWorkouts, []);
  const library = useLiveQuery(allExercises, []) ?? [];
  const [adding, setAdding] = useState(false);
  if (!workouts) return null;
  const names = new Map(library.map((e) => [e.id, e.name]));

  return (
    <>
      {adding ? (
        <PastWorkoutForm onCancel={() => setAdding(false)} onCreated={(id) => { setAdding(false); onOpen(id); }} />
      ) : (
        <button className="wide add-past" onClick={() => setAdding(true)}>＋ Add a past workout (e.g. from your paper log)</button>
      )}
      {workouts.length === 0 ? (
        <p className="placeholder">Finished workouts show up here.</p>
      ) : (
        <ul className="history">
          {workouts.map((w) => {
            const sets = w.entries.reduce((n, e) => n + e.sets.length, 0);
            return (
              <li key={w.id}>
                <button onClick={() => onOpen(w.id!)}>
                  <div className="row-between">
                    <b>{w.sessionType}</b>
                    <span className="muted small">{formatDate(w.date)}</span>
                  </div>
                  <div className="muted small">
                    {w.entries.length} exercise{w.entries.length === 1 ? '' : 's'} · {sets} set{sets === 1 ? '' : 's'} — {w.entries.map((e) => names.get(e.exerciseId) ?? e.exerciseId).join(', ')}
                  </div>
                  {w.note && <div className="small workout-note-inline">{w.note}</div>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function PastWorkoutForm({ onCreated, onCancel }: { onCreated: (id: number) => void; onCancel: () => void }) {
  const [date, setDate] = useState(addDays(localDate(), -1));
  const [type, setType] = useState<SessionType>('Upper A');
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="card">
      <h2>Add a past workout</h2>
      <p className="small muted">Pick the day, then type the sets the same way as in the gym.</p>
      <div className="row">
        <input type="date" aria-label="Workout date" value={date} max={localDate()} onChange={(e) => setDate(e.target.value)} />
        <select aria-label="Session type" value={type} onChange={(e) => setType(e.target.value as SessionType)}>
          {SESSION_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      {error && <p className="warn-text small" role="alert">{error}</p>}
      <div className="row" style={{ marginTop: 8 }}>
        <button onClick={onCancel}>Cancel</button>
        <button
          className="primary"
          onClick={async () => {
            try { onCreated((await createPastWorkout(type, date)).id!); } catch (e) { setError((e as Error).message); }
          }}
        >
          Continue
        </button>
      </div>
    </div>
  );
}

function ExerciseList({ onOpen }: { onOpen: (id: string) => void }) {
  const data = useLiveQuery(async () => {
    const [workouts, library] = await Promise.all([finishedWorkouts(), allExercises()]);
    const lastDate = new Map<string, string>();
    for (const w of workouts) for (const id of w.exerciseIds) if (!lastDate.has(id) || w.date > lastDate.get(id)!) lastDate.set(id, w.date);
    return [...lastDate.entries()]
      .sort((a, b) => b[1].localeCompare(a[1]))
      .map(([id, date]) => {
        const ex = library.find((e) => e.id === id);
        const r = recordsFrom(sessionsFor(id, workouts, ex));
        return { id, name: ex?.name ?? id, date, sessions: r.sessions, best: r.best?.value, repsOnly: !!ex?.bodyweight };
      });
  }, []);
  if (!data) return null;
  if (data.length === 0) return <p className="placeholder">Exercises you log show up here, with charts.</p>;
  return (
    <ul className="history">
      {data.map((d) => (
        <li key={d.id}>
          <button onClick={() => onOpen(d.id)}>
            <div className="row-between">
              <b>{d.name}</b>
              <span className="muted small">{formatDate(d.date)}</span>
            </div>
            <div className="muted small">
              {d.sessions} session{d.sessions === 1 ? '' : 's'}
              {d.best !== undefined ? ` · best ${d.repsOnly ? `${d.best} reps` : `est. 1RM ${d.best} kg`}` : ''}
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
