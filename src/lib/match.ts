import type { Exercise } from './types';

function words(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
}

/**
 * Ranks exercises for a typed query: exact name/alias, then prefix, then
 * every query word found at the start of some word of the name or alias.
 */
export function searchExercises(query: string, library: Exercise[], limit = 8): Exercise[] {
  const q = words(query);
  if (q.length === 0) return [];
  const qJoined = q.join(' ');
  const scored: { ex: Exercise; score: number }[] = [];
  for (const ex of library) {
    let best = 0;
    for (const label of [ex.name, ...ex.aliases]) {
      const l = words(label);
      const lJoined = l.join(' ');
      let score = 0;
      if (lJoined === qJoined) score = 100;
      else if (lJoined.startsWith(qJoined)) score = 80;
      else if (q.every((w) => l.some((lw) => lw.startsWith(w)))) score = 60 - Math.min(l.length, 10);
      if (score > best) best = score;
    }
    if (best > 0) scored.push({ ex, score: best });
  }
  scored.sort((a, b) => b.score - a.score || a.ex.name.localeCompare(b.ex.name));
  return scored.slice(0, limit).map((s) => s.ex);
}

/** The single exercise a quick-entry line refers to, if the match is unambiguous enough. */
export function matchExercise(query: string, library: Exercise[]): Exercise | undefined {
  return searchExercises(query, library, 1)[0];
}

export function slugify(name: string): string {
  return words(name).join('-');
}
