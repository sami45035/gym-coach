import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addRestriction, allExercises, finishedWorkouts, listRestrictions, localDate, removeRestriction } from '../lib/db';
import { coach, type CoachSettings, type Finding } from '../lib/coach';
import { getCoachSettings, setCoachSettings } from '../lib/settings';
import { searchExercises } from '../lib/match';
import type { RestrictionMode, RestrictionScope } from '../lib/types';

const TONE: Record<Finding['tone'], { icon: string; label: string }> = {
  warn: { icon: '⚠', label: 'Needs attention' },
  good: { icon: '✓', label: 'Good' },
  info: { icon: 'ℹ', label: 'Note' },
};

export function CoachScreen() {
  const [settings, setSettings] = useState<CoachSettings>(getCoachSettings);
  const [showSettings, setShowSettings] = useState(false);
  const data = useLiveQuery(async () => {
    const [workouts, library, restrictions] = await Promise.all([finishedWorkouts(), allExercises(), listRestrictions()]);
    return { workouts, library, restrictions };
  }, []);
  const findings = useMemo(() => {
    if (!data) return [];
    return coach({ workouts: data.workouts, byId: new Map(data.library.map((e) => [e.id, e])), restrictions: data.restrictions, today: localDate(), settings });
  }, [data, settings]);
  if (!data) return null;

  function save(next: CoachSettings) { setCoachSettings(next); setSettings(next); }

  return (
    <div>
      <p className="small muted">Your review, from your own log. It updates as you log.</p>
      <ul className="findings">
        {findings.map((f) => <FindingCard key={f.key} f={f} />)}
      </ul>

      <Restrictions />

      <section className="card">
        <button className="link" onClick={() => setShowSettings((s) => !s)} aria-expanded={showSettings}>
          {showSettings ? '▾' : '▸'} Coach settings
        </button>
        {showSettings && (
          <div className="coach-settings">
            <Choice label="Workouts per week" value={settings.daysPerWeek} options={[2, 3, 4, 5, 6]} onPick={(v) => save({ ...settings, daysPerWeek: v })} />
            <Choice label="Top of your rep range (all sets there = add weight)" value={settings.repTop} options={[8, 10, 12, 15]} onPick={(v) => save({ ...settings, repTop: v })} />
            <Choice label="Weeks without a new best = stalled" value={settings.stallWeeks} options={[2, 3, 4]} onPick={(v) => save({ ...settings, stallWeeks: v })} />
          </div>
        )}
      </section>
    </div>
  );
}

function Choice({ label, value, options, onPick }: { label: string; value: number; options: number[]; onPick: (v: number) => void }) {
  return (
    <div className="choice">
      <span className="small muted">{label}</span>
      <div className="row">
        {options.map((o) => <button key={o} className={o === value ? 'primary' : ''} onClick={() => onPick(o)}>{o}</button>)}
      </div>
    </div>
  );
}

function FindingCard({ f }: { f: Finding }) {
  const [open, setOpen] = useState(false);
  const tone = TONE[f.tone];
  return (
    <li className={`finding ${f.tone}`}>
      <div className="finding-head">
        <span className="finding-icon" aria-label={tone.label} title={tone.label}>{tone.icon}</span>
        <b>{f.title}</b>
      </div>
      <p className="small">{f.detail}</p>
      {f.evidence.length > 0 && (
        <>
          <button className="link small" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? 'Hide the numbers' : 'Show the numbers'}
          </button>
          {open && <ul className="evidence small">{f.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>}
        </>
      )}
    </li>
  );
}

function Restrictions() {
  const rows = useLiveQuery(listRestrictions, []);
  const library = useLiveQuery(allExercises, []) ?? [];
  const [adding, setAdding] = useState(false);
  const [scope, setScope] = useState<RestrictionScope>('lower');
  const [mode, setMode] = useState<RestrictionMode>('paused');
  const [query, setQuery] = useState('');
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const names = new Map(library.map((e) => [e.id, e.name]));
  const matches = scope === 'exercise' && query && !exerciseId ? searchExercises(query, library, 5) : [];

  async function save() {
    setError(null);
    try {
      await addRestriction({ scope, mode, note, ...(scope === 'exercise' ? { exerciseId: exerciseId ?? undefined } : {}) });
      setAdding(false); setQuery(''); setExerciseId(null); setNote('');
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <section className="card">
      <h2>Restrictions</h2>
      <p className="small muted">
        For injuries: set these from what your physio or doctor tells you. <b>Paused</b> = left out of plans, no weight advice, not counted as missed.
        <b> Light only</b> = keep doing it, but the coach never suggests adding weight. The app gives no medical advice.
      </p>
      {rows && rows.length > 0 && (
        <ul className="restrictions">
          {rows.map((r) => (
            <li key={r.id}>
              <div>
                <b>{r.scope === 'exercise' ? names.get(r.exerciseId!) ?? r.exerciseId : r.scope === 'lower' ? 'Lower body' : 'Upper body'}</b>
                <span className={`tag ${r.mode}`}>{r.mode === 'paused' ? 'Paused' : 'Light only'}</span>
                {r.note && <div className="small muted">“{r.note}”</div>}
              </div>
              <button className="link danger-text" onClick={() => { if (confirm('Remove this restriction?')) void removeRestriction(r.id!); }}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {!adding ? (
        <button onClick={() => setAdding(true)}>＋ Add a restriction</button>
      ) : (
        <div className="restriction-form">
          <div className="row">
            {(['lower', 'upper', 'exercise'] as RestrictionScope[]).map((s) => (
              <button key={s} className={scope === s ? 'primary' : ''} onClick={() => { setScope(s); setExerciseId(null); }}>
                {s === 'lower' ? 'Lower body' : s === 'upper' ? 'Upper body' : 'One exercise'}
              </button>
            ))}
          </div>
          {scope === 'exercise' && (
            exerciseId ? (
              <p className="small">Exercise: <b>{names.get(exerciseId)}</b> <button className="link small" onClick={() => setExerciseId(null)}>change</button></p>
            ) : (
              <>
                <input aria-label="Find exercise" placeholder="Type the exercise, e.g. leg press" value={query} onChange={(e) => setQuery(e.target.value)} />
                <div className="suggestions">
                  {matches.map((m) => <button key={m.id} onClick={() => setExerciseId(m.id)}>{m.name}</button>)}
                </div>
              </>
            )
          )}
          <div className="row">
            <button className={mode === 'paused' ? 'primary' : ''} onClick={() => setMode('paused')}>Paused</button>
            <button className={mode === 'light' ? 'primary' : ''} onClick={() => setMode('light')}>Light only</button>
          </div>
          <input aria-label="Note" placeholder="What the physio said (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          {error && <p className="warn-text small" role="alert">{error}</p>}
          <div className="row">
            <button onClick={() => setAdding(false)}>Cancel</button>
            <button className="primary" onClick={() => void save()}>Save restriction</button>
          </div>
        </div>
      )}
    </section>
  );
}
