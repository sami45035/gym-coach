import { useState } from 'react';
import { getActiveWorkout, resetTemplate, saveTemplate, startWorkout } from '../lib/db';
import { getCoachSettings, setCoachSettings } from '../lib/settings';
import { searchExercises } from '../lib/match';
import { DEFAULT_TEMPLATES } from '../lib/templates';
import type { Exercise, PlannedItem, Template, TemplateItem } from '../lib/types';
import type { PlanDay } from '../lib/plan';
import { usePlan } from '../components/usePlan';

const STATUS: Record<PlannedItem['status'], { label: string; cls: string } | null> = {
  normal: null,
  up: { label: '↑ Go up', cls: 'up' },
  light: { label: 'Light only', cls: 'light' },
  deload: { label: '↓ Lighter', cls: 'deload' },
  new: { label: 'New', cls: 'new' },
};

export const REP_RANGES: [number, number][] = [[5, 8], [6, 10], [8, 12], [10, 15], [12, 20]];

export function targetText(i: Pick<PlannedItem, 'sets' | 'repLow' | 'repHigh' | 'targetWeight'>, ex?: Exercise): string {
  const base = `${i.sets} × ${i.repLow}–${i.repHigh}`;
  if (i.targetWeight === null) return `${base} · pick a weight`;
  if (i.targetWeight === 0) return `${base} · bodyweight`;
  return `${base} @ ${i.targetWeight} kg${ex?.perHand ? ' per hand' : ''}`;
}

export function PlanScreen({ onStarted }: { onStarted: () => void }) {
  const [version, setVersion] = useState(0);
  const data = usePlan(version);
  const [editing, setEditing] = useState<Template['sessionType'] | null>(null);
  if (!data) return null;
  const { plan, byId, templates, library } = data;
  const days = getCoachSettings().daysPerWeek;

  async function start(day: PlanDay) {
    if (await getActiveWorkout()) { alert('Finish the workout you have open on the Log tab first.'); return; }
    await startWorkout(day.sessionType, undefined, day.items);
    onStarted();
  }

  if (editing) {
    return <TemplateEditor template={templates.find((t) => t.sessionType === editing)!} library={library} byId={byId} onDone={() => setEditing(null)} />;
  }

  return (
    <div>
      <p className="small muted">Your next {days} sessions, drafted from your own log. Targets update as you log.</p>
      <div className="choice">
        <span className="small muted">Workouts per week</span>
        <div className="row">
          {[2, 3, 4, 5, 6].map((n) => (
            <button key={n} className={n === days ? 'primary' : ''} onClick={() => { setCoachSettings({ ...getCoachSettings(), daysPerWeek: n }); setVersion((v) => v + 1); }}>{n}</button>
          ))}
        </div>
      </div>

      {plan.deloadWeek && (
        <div className="finding warn plan-banner" role="status">
          <div className="finding-head"><span className="finding-icon" aria-label="Needs attention">⚠</span><b>Lighter week</b></div>
          <p className="small">{plan.deloadReason}. Every weight is about 90% with one set fewer; you'll build back up next week.</p>
        </div>
      )}

      {plan.days.map((day, d) => (
        <section className="card plan-day" key={d}>
          <div className="card-head">
            <h2><span className="muted small">Day {d + 1} · </span>{day.sessionType}</h2>
            <button className="link" onClick={() => setEditing(day.sessionType)}>Edit exercises</button>
          </div>
          {day.paused && <p className="small warn-text">Leg work is paused by your restriction. Only the exercises outside it are left.</p>}
          {day.items.length === 0 ? (
            <p className="small muted">Nothing to do in this session.</p>
          ) : (
            <ol className="plan-items">
              {day.items.map((i, k) => <PlanRow key={k} item={i} ex={byId.get(i.exerciseId)} />)}
            </ol>
          )}
          {day.leftOut.length > 0 && (
            <p className="small muted">Left out: {day.leftOut.map((l) => `${byId.get(l.exerciseId)?.name ?? l.exerciseId} (${l.reason})`).join(', ')}</p>
          )}
          {day.items.length > 0 && <button className={d === 0 ? 'primary wide' : 'wide'} onClick={() => void start(day)}>Start {day.sessionType}{d === 0 ? ' (next up)' : ''}</button>}
        </section>
      ))}
      <p className="small muted">Rules: all sets at the top of the range → +2.5 kg. Otherwise the same weight, more reps. Stalled or dropping → one lighter session. “Light only” → never heavier.</p>
    </div>
  );
}

function PlanRow({ item, ex }: { item: PlannedItem; ex?: Exercise }) {
  const [open, setOpen] = useState(false);
  const status = STATUS[item.status];
  return (
    <li>
      <button className="plan-row" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="plan-name">{ex?.name ?? item.exerciseId}{status && <span className={`tag ${status.cls}`}>{status.label}</span>}</span>
        <span className="plan-target">{targetText(item, ex)}</span>
      </button>
      {open && <p className="small muted plan-why">{item.why}</p>}
    </li>
  );
}

function TemplateEditor({ template, library, byId, onDone }: { template: Template; library: Exercise[]; byId: Map<string, Exercise>; onDone: () => void }) {
  const [items, setItems] = useState<TemplateItem[]>(template.items);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const matches = query ? searchExercises(query, library, 5).filter((m) => !items.some((i) => i.exerciseId === m.id)) : [];

  async function save(next: TemplateItem[]) {
    setError(null);
    setItems(next);
    try { await saveTemplate({ sessionType: template.sessionType, items: next }); } catch (e) { setError((e as Error).message); }
  }
  const change = (k: number, patch: Partial<TemplateItem>) => void save(items.map((i, j) => (j === k ? { ...i, ...patch } : i)));
  const move = (k: number, by: number) => {
    const next = [...items];
    const [it] = next.splice(k, 1);
    next.splice(k + by, 0, it);
    void save(next);
  };

  return (
    <div>
      <div className="row-between">
        <h2>{template.sessionType}</h2>
        <button className="primary" onClick={onDone}>Done</button>
      </div>
      <p className="small muted">Changes save straight away. Your cap is 6 exercises; extras are left out of the plan.</p>
      {items.map((i, k) => (
        <section className="card" key={i.exerciseId}>
          <div className="card-head">
            <h2>{k + 1}. {byId.get(i.exerciseId)?.name ?? i.exerciseId}</h2>
            <div className="row">
              <button className="link" aria-label="Move up" disabled={k === 0} onClick={() => move(k, -1)}>↑</button>
              <button className="link" aria-label="Move down" disabled={k === items.length - 1} onClick={() => move(k, 1)}>↓</button>
              <button className="link danger-text" onClick={() => void save(items.filter((_, j) => j !== k))}>Remove</button>
            </div>
          </div>
          <div className="row">
            <span className="small muted">Sets</span>
            <button aria-label="Fewer sets" disabled={i.sets <= 1} onClick={() => change(k, { sets: i.sets - 1 })}>−</button>
            <b>{i.sets}</b>
            <button aria-label="More sets" disabled={i.sets >= 10} onClick={() => change(k, { sets: i.sets + 1 })}>+</button>
          </div>
          <div className="row tpl-reps">
            <span className="small muted">Reps</span>
            {REP_RANGES.map(([lo, hi]) => (
              <button key={lo} className={i.repLow === lo && i.repHigh === hi ? 'primary' : ''} onClick={() => change(k, { repLow: lo, repHigh: hi })}>{lo}–{hi}</button>
            ))}
          </div>
        </section>
      ))}
      <section className="card">
        <h2>Add an exercise</h2>
        <input aria-label="Find exercise to add" placeholder="Type the exercise, e.g. hack squat" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="suggestions">
          {matches.map((m) => (
            <button key={m.id} onClick={() => { setQuery(''); void save([...items, { exerciseId: m.id, sets: 3, repLow: 8, repHigh: 12 }]); }}>{m.name}</button>
          ))}
        </div>
        <p className="small muted">Not in the list? Log it once on the Log tab to create it, then add it here.</p>
      </section>
      {error && <p className="warn-text small" role="alert">{error}</p>}
      <button
        className="wide"
        onClick={async () => {
          if (!confirm(`Put ${template.sessionType} back to the starting exercises?`)) return;
          await resetTemplate(template.sessionType);
          setItems(DEFAULT_TEMPLATES.find((t) => t.sessionType === template.sessionType)!.items);
        }}
      >
        Reset to the starting template
      </button>
    </div>
  );
}
