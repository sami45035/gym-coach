import { useLiveQuery } from 'dexie-react-hooks';
import { allExercises, earlierWorkoutsWith } from '../lib/db';
import { isRepsOnly, recordsFrom, sessionsFor } from '../lib/stats';
import { formatDate, formatSets, formatWeight } from '../lib/format';
import { LineChart } from '../components/LineChart';

export function ExerciseDetail({ exerciseId, onBack }: { exerciseId: string; onBack: () => void }) {
  const ex = useLiveQuery(async () => (await allExercises()).find((e) => e.id === exerciseId) ?? null, [exerciseId]);
  const sessions = useLiveQuery(async () => sessionsFor(exerciseId, await earlierWorkoutsWith(exerciseId), ex ?? undefined), [exerciseId, ex]);
  if (ex === undefined || sessions === undefined) return null;

  const records = recordsFrom(sessions);
  const repsOnly = isRepsOnly(ex ?? undefined);
  const scored = sessions.filter((s) => s.bestScore !== null);
  // e1RM where it applies; otherwise fall back to the heaviest weight per session.
  const useScore = scored.length > 0;
  const points = (useScore ? scored : sessions).map((s) => ({
    date: s.date,
    value: useScore ? s.bestScore! : s.topWeight,
    detail: formatSets(s.sets, ex ?? undefined),
  }));
  const unit = repsOnly ? 'reps' : 'kg';
  const chartLabel = repsOnly ? 'Best set (reps) per session' : useScore ? 'Estimated 1-rep max per session (kg)' : 'Heaviest weight per session (kg)';

  return (
    <div>
      <button className="link back" onClick={onBack}>← All exercises</button>
      <h2 className="detail-title">{ex?.name ?? exerciseId}</h2>
      {ex?.perHand && <p className="small muted">Weights are per hand.</p>}

      <div className="tiles">
        <div className="tile">
          <span className="small muted">{repsOnly ? 'Most reps' : 'Best est. 1RM'}</span>
          <b>{records.best ? `${records.best.value}${repsOnly ? '' : ' kg'}` : '—'}</b>
          <span className="small muted">{records.best ? formatDate(records.best.date) : ''}</span>
        </div>
        {!repsOnly && (
          <div className="tile">
            <span className="small muted">Heaviest set</span>
            <b>{records.heaviest ? `${formatWeight(records.heaviest.weight)}×${records.heaviest.reps}` : '—'}</b>
            <span className="small muted">{records.heaviest ? formatDate(records.heaviest.date) : ''}</span>
          </div>
        )}
        <div className="tile">
          <span className="small muted">Sessions</span>
          <b>{records.sessions}</b>
        </div>
      </div>

      {points.length >= 2 ? (
        <LineChart points={points} unit={unit} label={chartLabel} />
      ) : (
        <p className="muted small">The chart appears after two sessions.</p>
      )}
      {useScore && !repsOnly && (
        <p className="small muted">Estimated 1-rep max = weight × (1 + reps ÷ 30), from your best set. It lets sets with different reps be compared; it is not a test of your real max.</p>
      )}

      <h3 className="section">All sessions</h3>
      <table className="table">
        <thead><tr><th>Date</th><th>Sets</th><th>{repsOnly ? 'Best' : 'e1RM'}</th></tr></thead>
        <tbody>
          {[...sessions].reverse().map((s) => (
            <tr key={s.workoutId}>
              <td>{formatDate(s.date)}</td>
              <td>{formatSets(s.sets, ex ?? undefined)}</td>
              <td>{s.bestScore ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
