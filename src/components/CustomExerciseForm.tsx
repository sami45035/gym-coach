import { useState } from 'react';
import { addCustomExercise } from '../lib/db';
import type { Exercise, Muscle, RepUnit } from '../lib/types';
import { MUSCLES } from '../lib/types';

interface Props {
  initialName: string;
  onCreated: (ex: Exercise) => void;
  onCancel: () => void;
}

export function CustomExerciseForm({ initialName, onCreated, onCancel }: Props) {
  const [name, setName] = useState(initialName.replace(/\b\w/g, (c) => c.toUpperCase()));
  const [muscles, setMuscles] = useState<Muscle[]>([]);
  const [bodyweight, setBodyweight] = useState(false);
  const [perHand, setPerHand] = useState(false);
  const [repUnit, setRepUnit] = useState<RepUnit>('reps');
  const [error, setError] = useState<string | null>(null);

  function toggle(m: Muscle) {
    setMuscles((ms) => (ms.includes(m) ? ms.filter((x) => x !== m) : [...ms, m]));
  }

  async function save() {
    if (muscles.length === 0) { setError('Pick at least one muscle, so the coach can count your sets.'); return; }
    try {
      const ex = await addCustomExercise({
        name,
        muscles,
        bodyweight,
        perHand,
        repUnit: repUnit === 'reps' ? undefined : repUnit,
        aliases: initialName.trim().toLowerCase() !== name.trim().toLowerCase() ? [initialName.trim()] : [],
      });
      onCreated(ex);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <div className="sheet" role="dialog" aria-label="New exercise" onClick={(e) => e.stopPropagation()}>
        <h2>New exercise</h2>
        <label className="field">Name <input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <p className="small muted">Muscles worked (first = main)</p>
        <div className="toggles">
          {MUSCLES.map((m) => (
            <button key={m} className={`chip ${muscles.includes(m) ? 'on' : ''}`} onClick={() => toggle(m)}>{m}</button>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={bodyweight} onChange={(e) => setBodyweight(e.target.checked)} /> Bodyweight exercise</label>
        <label className="check"><input type="checkbox" checked={perHand} onChange={(e) => setPerHand(e.target.checked)} /> Weight is per hand (dumbbells)</label>
        <label className="field">The number after “x” counts
          <select value={repUnit} onChange={(e) => setRepUnit(e.target.value as RepUnit)}>
            <option value="reps">reps</option>
            <option value="sec">seconds</option>
            <option value="m">metres</option>
          </select>
        </label>
        {error && <p className="warn-text" role="alert">{error}</p>}
        <div className="row">
          <button onClick={onCancel}>Cancel</button>
          <button className="primary" onClick={() => void save()}>Save exercise</button>
        </div>
      </div>
    </div>
  );
}
