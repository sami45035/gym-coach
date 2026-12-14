import type { Exercise, LoggedSet } from './types';

export function formatWeight(w: number): string {
  return w === 0 ? 'BW' : String(Number(w.toFixed(2)));
}

export function formatSet(s: LoggedSet, ex?: Exercise): string {
  const unit = ex?.repUnit === 'sec' ? 's' : ex?.repUnit === 'm' ? 'm' : '';
  return `${formatWeight(s.weight)}×${s.reps}${unit}`;
}

/** "60×8, 60×8, 65×6" collapsed to "60×8 ×2, 65×6". */
export function formatSets(sets: LoggedSet[], ex?: Exercise): string {
  const parts: string[] = [];
  for (let i = 0; i < sets.length; ) {
    let j = i;
    while (j + 1 < sets.length && sets[j + 1].weight === sets[i].weight && sets[j + 1].reps === sets[i].reps) j++;
    const n = j - i + 1;
    parts.push(formatSet(sets[i], ex) + (n > 1 ? ` ×${n}` : ''));
    i = j + 1;
  }
  return parts.join(', ');
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
