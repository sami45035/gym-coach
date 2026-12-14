import { useLiveQuery } from 'dexie-react-hooks';
import { finishedWorkouts, getActiveWorkout, startWorkout } from '../lib/db';
import { SESSION_TYPES } from '../lib/types';
import { formatDate } from '../lib/format';
import { planFor } from '../lib/plan';
import { WorkoutEditor } from '../components/WorkoutEditor';
import { usePlan } from '../components/usePlan';

export function LogScreen() {
  const active = useLiveQuery(async () => (await getActiveWorkout()) ?? null, []);
  const recent = useLiveQuery(async () => (await finishedWorkouts()).slice(0, 1), []) ?? [];
  const planData = usePlan();

  if (active === undefined || !planData) return null; // loading
  if (active) return <WorkoutEditor workoutId={active.id!} />;

  const last = recent[0];
  // The plan's Day 1 is the next session in the Upper A → Lower A → Upper B → Lower B rotation.
  const suggested = planData.plan.days[0]?.sessionType;

  return (
    <div className="start">
      <p className="muted">
        {last ? <>Last workout: <b>{last.sessionType}</b> on {formatDate(last.date)}</> : 'No workouts logged yet.'}
      </p>
      <h2>Start a workout</h2>
      <div className="session-grid">
        {SESSION_TYPES.map((t) => {
          const plan = planFor(planData.plan, t);
          return (
            <button key={t} className={t === suggested ? 'primary big' : 'big'} onClick={() => void startWorkout(t, undefined, plan)}>
              {t}
              {t === suggested && <span className="small">next up</span>}
              {plan && <span className="small">{plan.length} planned</span>}
            </button>
          );
        })}
      </div>
      <p className="small muted">Planned sessions start with their exercises and targets filled in. Change them on the Plan tab.</p>
    </div>
  );
}
