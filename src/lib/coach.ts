/**
 * The weekly coach: plain rules over the user's own log (D4). Every finding carries the
 * numbers it came from. Restrictions (D8) switch off progression advice and missed-day
 * warnings for the restricted areas; the app never gives medical advice.
 */
import type { Exercise, Muscle, Restriction, RestrictionMode, Workout } from './types';
import { LOWER_REGION, UPPER_REGION } from './types';
import { addDays, personalRecords, recordsFrom, sessionsFor, sortChronological, weekStart, weeklySets } from './stats';
import { formatDate, formatSet, formatSets, formatWeight } from './format';

export interface CoachSettings {
  /** Workouts planned per week (the user's Upper/Lower split = 4). */
  daysPerWeek: number;
  /** Top of the rep range: all sets reaching it means "add weight". */
  repTop: number;
  /** Weeks without beating the best before an exercise counts as stalled. */
  stallWeeks: number;
}

export const DEFAULT_COACH_SETTINGS: CoachSettings = { daysPerWeek: 4, repTop: 12, stallWeeks: 3 };

export const VOLUME_LOW = 10;
export const VOLUME_HIGH = 20;
const MAJOR_MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes'];
const MAX_EXERCISES = 6;
const MAX_MINUTES = 60;

export type Tone = 'warn' | 'good' | 'info';

export interface Finding {
  key: string;
  tone: Tone;
  title: string;
  detail: string;
  /** The logged numbers behind the finding, one line each. */
  evidence: string[];
  exerciseId?: string;
}

export interface CoachInput {
  workouts: Workout[];
  byId: Map<string, Exercise>;
  restrictions: Restriction[];
  today: string;
  settings?: CoachSettings;
}

// ---------- restrictions ----------

export function regionOf(ex: Exercise | undefined): 'lower' | 'upper' | null {
  const main = ex?.muscles[0];
  if (!main) return null;
  if (LOWER_REGION.includes(main)) return 'lower';
  if (UPPER_REGION.includes(main)) return 'upper';
  return null;
}

/** The restriction that applies to an exercise: its own one first, then its body region's. */
export function restrictionFor(ex: Exercise | undefined, restrictions: Restriction[]): Restriction | undefined {
  if (!ex) return undefined;
  const own = restrictions.find((r) => r.scope === 'exercise' && r.exerciseId === ex.id);
  if (own) return own;
  const region = regionOf(ex);
  return region ? restrictions.find((r) => r.scope === region) : undefined;
}

function regionRestriction(region: 'lower' | 'upper', restrictions: Restriction[]): RestrictionMode | undefined {
  return restrictions.find((r) => r.scope === region)?.mode;
}

// ---------- helpers ----------

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

export function isLowerSession(w: Workout, byId: Map<string, Exercise>): boolean {
  if (w.sessionType.startsWith('Lower')) return true;
  if (w.sessionType !== 'Other') return false;
  let lower = 0;
  let total = 0;
  for (const e of w.entries) {
    total += e.sets.length;
    if (regionOf(byId.get(e.exerciseId)) === 'lower') lower += e.sets.length;
  }
  return total > 0 && lower * 2 > total;
}

function scoreText(v: number, ex?: Exercise): string {
  return ex?.bodyweight ? `${v} reps` : `est. 1RM ${v} kg`;
}

// ---------- the coach ----------

export function coach({ workouts, byId, restrictions, today, settings = DEFAULT_COACH_SETTINGS }: CoachInput): Finding[] {
  const done = sortChronological(workouts.filter((w) => w.status === 'done' && w.date <= today));
  const findings: Finding[] = [];

  if (restrictions.length > 0) {
    findings.push({
      key: 'restrictions',
      tone: 'info',
      title: 'Restrictions are on',
      detail: 'Set by you from your physio’s advice. The coach won’t push weight on these, won’t warn about drops there, and won’t count paused leg days as missed. It gives no medical advice.',
      evidence: restrictions.map((r) => {
        const what = r.scope === 'exercise' ? (byId.get(r.exerciseId!)?.name ?? r.exerciseId!) : r.scope === 'lower' ? 'Lower body' : 'Upper body';
        return `${what}: ${r.mode === 'paused' ? 'paused' : 'light only'}${r.note ? ` (“${r.note}”)` : ''}`;
      }),
    });
  }

  if (done.length === 0) {
    findings.push({ key: 'empty', tone: 'info', title: 'Nothing to review yet', detail: 'Log a few workouts and the coach will start spotting stalls, progress and skipped days.', evidence: [] });
    return findings;
  }

  const thisWeek = weekStart(today);
  const lastWeek = addDays(thisWeek, -7);
  const firstWeek = weekStart(done[0].date);
  const inWeek = (w: Workout, week: string) => w.date >= week && w.date < addDays(week, 7);

  // ----- per-exercise rules -----
  // Findings built on incomplete workouts (e.g. loaded from the chat) say so.
  const noted = new Set(done.filter((w) => w.note).map((w) => w.id));
  const PARTIAL = ' Based partly on incomplete workouts from the chat, so check it against what you remember.';
  const caveat = (ids: number[]) => (ids.some((i) => noted.has(i)) ? PARTIAL : '');
  const exerciseIds = [...new Set(done.flatMap((w) => w.exerciseIds))];
  for (const id of exerciseIds) {
    const ex = byId.get(id);
    const sessions = sessionsFor(id, done, ex);
    const latest = sessions[sessions.length - 1];
    if (!latest) continue;
    const restricted = restrictionFor(ex, restrictions);
    const name = ex?.name ?? id;
    const recent = daysBetween(latest.date, today) <= 14;

    // New records in the last 7 days (shown even when restricted: it's history, not advice).
    for (let i = 0; i < sessions.length; i++) {
      const s = sessions[i];
      if (daysBetween(s.date, today) > 6 || i === 0) continue;
      const flags = personalRecords(s.sets, recordsFrom(sessions.slice(0, i)), ex);
      for (const [idx, kinds] of flags) {
        const set = s.sets[idx];
        findings.push({
          key: `pr-${id}-${s.date}`,
          tone: 'good',
          title: `New record: ${name}`,
          detail: `${formatSet(set, ex)} on ${formatDate(s.date)}${kinds.includes('heaviest') ? ', your heaviest yet' : ''}.`,
          evidence: sessions.slice(Math.max(0, i - 2), i + 1).map((x) => `${formatDate(x.date)}: ${formatSets(x.sets, ex)}`),
          exerciseId: id,
        });
      }
    }

    if (restricted) continue; // no progression, stall or drop advice on restricted exercises

    // Ready to add weight: every set at the session's top weight reached the top of the range.
    if (recent && !ex?.bodyweight && (ex?.repUnit ?? 'reps') === 'reps') {
      const top = latest.topWeight;
      const atTop = latest.sets.filter((s) => s.weight === top);
      if (top > 0 && atTop.length >= 2 && atTop.every((s) => s.reps >= settings.repTop)) {
        findings.push({
          key: `progress-${id}`,
          tone: 'good',
          title: `Ready to go up: ${name}`,
          detail: `Last time all ${atTop.length} sets at ${formatWeight(top)} kg${ex?.perHand ? ' per hand' : ''} reached ${settings.repTop}+ reps. Next time try the next weight up (about +2.5 kg) and build back up to ${settings.repTop}.${caveat([latest.workoutId])}`,
          evidence: [`${formatDate(latest.date)}: ${formatSets(latest.sets, ex)}`],
          exerciseId: id,
        });
      }
    }

    // Stalled: the best was set long enough ago, with 2+ sessions since that didn't beat it.
    let stalled = false;
    const scored = sessions.filter((s) => s.bestScore !== null);
    if (scored.length >= 3 && daysBetween(latest.date, today) <= 28) {
      const best = Math.max(...scored.map((s) => s.bestScore!));
      const bestAt = scored.findIndex((s) => s.bestScore === best);
      const since = scored.slice(bestAt + 1);
      if (since.length >= 2 && daysBetween(scored[bestAt].date, today) >= settings.stallWeeks * 7) {
        stalled = true;
        findings.push({
          key: `stall-${id}`,
          tone: 'warn',
          title: `${name} has stalled`,
          detail: `Your best (${scoreText(best, ex)}) was on ${formatDate(scored[bestAt].date)}, and the ${since.length} sessions since haven’t beaten it. Options: a lighter week, a different rep range, or a variation of the exercise.${caveat(scored.slice(bestAt).map((x) => x.workoutId))}`,
          evidence: scored.slice(bestAt).map((s) => `${formatDate(s.date)}: ${formatSets(s.sets, ex)} (${scoreText(s.bestScore!, ex)})`),
          exerciseId: id,
        });
      }
    }

    // Going down: three sessions in a row, each worse than the one before.
    if (!stalled && recent && scored.length >= 3) {
      const last3 = scored.slice(-3);
      if (last3[0].bestScore! > last3[1].bestScore! && last3[1].bestScore! > last3[2].bestScore!) {
        findings.push({
          key: `drop-${id}`,
          tone: 'warn',
          title: `${name} is going down`,
          detail: `Your best set dropped three sessions in a row (${last3.map((s) => s.bestScore).join(' → ')}). That is often sleep, food or tiredness; a lighter session or an extra rest day can help.${caveat(last3.map((x) => x.workoutId))}`,
          evidence: last3.map((s) => `${formatDate(s.date)}: ${formatSets(s.sets, ex)}`),
          exerciseId: id,
        });
      }
    }
  }

  // ----- weekly rules (last two complete weeks, never before the first logged week) -----
  const weeks = [addDays(thisWeek, -14), lastWeek].filter((w) => w >= firstWeek);
  const lowerMode = regionRestriction('lower', restrictions);
  const plannedLower = settings.daysPerWeek >= 4 ? 2 : 1;

  if (weeks.length > 0) {
    if (lowerMode === 'paused') {
      findings.push({ key: 'legs-paused', tone: 'info', title: 'Leg days are paused', detail: 'Lower body is paused by your restriction, so missed leg days aren’t counted.', evidence: [] });
    } else {
      const rows = weeks.map((wk) => ({ wk, n: done.filter((w) => inWeek(w, wk) && isLowerSession(w, byId)).length }));
      const missed = rows.reduce((m, r) => m + Math.max(0, plannedLower - r.n), 0);
      const evidence = rows.map((r) => `Week of ${formatDate(r.wk)}: ${r.n} of ${plannedLower} leg days`);
      if (missed > 0) {
        findings.push({
          key: 'legs-skipped',
          tone: 'warn',
          title: `Legs skipped ${missed === 1 ? 'once' : `${missed} times`} in the last ${weeks.length === 1 ? 'week' : '2 weeks'}`,
          detail: `Your plan has ${plannedLower} leg day${plannedLower === 1 ? '' : 's'} a week.${lowerMode === 'light' ? ' Lower body is on “light only”: a light leg day still counts.' : ''}`,
          evidence,
        });
      } else {
        findings.push({ key: 'legs-done', tone: 'good', title: 'Every leg day done', detail: `All planned leg days in the last ${weeks.length === 1 ? 'week' : '2 weeks'}.`, evidence });
      }
    }

    const lastWeekWorkouts = done.filter((w) => inWeek(w, lastWeek));
    if (lastWeek >= firstWeek) {
      const n = lastWeekWorkouts.length;
      findings.push({
        key: 'sessions',
        tone: n >= settings.daysPerWeek ? 'good' : n === 0 ? 'warn' : 'info',
        title: n === 0 ? 'No workouts last week' : `${n} of ${settings.daysPerWeek} workouts last week`,
        detail: n >= settings.daysPerWeek ? 'You hit your planned number of sessions.' : `Your plan is ${settings.daysPerWeek} a week.`,
        evidence: lastWeekWorkouts.map((w) => `${formatDate(w.date)}: ${w.sessionType}`),
      });
    }

    // Volume per muscle last week.
    if (lastWeekWorkouts.length > 0) {
      const rows = weeklySets(done, byId, lastWeek);
      const sets = (m: Muscle) => rows.find((r) => r.muscle === m)?.sets ?? 0;
      const skip = (m: Muscle) =>
        (LOWER_REGION.includes(m) && regionRestriction('lower', restrictions)) || (UPPER_REGION.includes(m) && regionRestriction('upper', restrictions));
      const low = MAJOR_MUSCLES.filter((m) => !skip(m) && sets(m) < VOLUME_LOW);
      const high = rows.filter((r) => !skip(r.muscle) && r.sets > VOLUME_HIGH);
      const partial = lastWeekWorkouts.some((w) => w.note);
      const caveat = partial ? ' Some workouts that week are incomplete (from the chat), so the real numbers were probably higher.' : '';
      if (low.length > 0) {
        findings.push({
          key: 'volume-low',
          tone: 'info',
          title: `Low volume last week: ${low.join(', ')}`,
          detail: `Building muscle usually takes about ${VOLUME_LOW}–${VOLUME_HIGH} hard sets per muscle per week.${caveat}`,
          evidence: low.map((m) => `${m}: ${sets(m)} sets`),
        });
      }
      if (high.length > 0) {
        findings.push({
          key: 'volume-high',
          tone: 'info',
          title: `A lot of volume last week: ${high.map((r) => r.muscle).join(', ')}`,
          detail: `Above ~${VOLUME_HIGH} sets a week, extra sets add more tiredness than growth for most people.`,
          evidence: high.map((r) => `${r.muscle}: ${r.sets} sets`),
        });
      }
    }
  }

  // ----- session length (your cap: 6 exercises / 60 minutes), last week and this week -----
  for (const w of done.filter((x) => x.date >= lastWeek)) {
    const n = new Set(w.exerciseIds).size;
    const minutes = w.finishedAt && w.finishedAt !== w.startedAt ? Math.round((w.finishedAt - w.startedAt) / 60000) : null;
    if (n > MAX_EXERCISES || (minutes !== null && minutes > MAX_MINUTES)) {
      findings.push({
        key: `cap-${w.id}`,
        tone: 'info',
        title: `Long session on ${formatDate(w.date)}`,
        detail: `Your cap is ${MAX_EXERCISES} exercises / ${MAX_MINUTES} minutes; fewer, harder exercises leave time for study and recover better.`,
        evidence: [`${n} exercises${minutes !== null ? `, ${minutes} min` : ''}`],
      });
    }
  }

  const order: Record<Tone, number> = { warn: 0, good: 1, info: 2 };
  return findings.sort((a, b) => (a.key === 'restrictions' ? -1 : b.key === 'restrictions' ? 1 : order[a.tone] - order[b.tone]));
}
