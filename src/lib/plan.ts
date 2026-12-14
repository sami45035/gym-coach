/**
 * Drafts the next sessions from the user's templates and their own log (Phase 4).
 * Targets come from simple, explainable rules; every item says why.
 */
import type { Exercise, PlannedItem, Restriction, SessionType, Template, TemplateItem, Workout } from './types';
import { coach, DEFAULT_COACH_SETTINGS, regionOf, restrictionFor, type CoachSettings } from './coach';
import { sessionsFor, sortChronological } from './stats';
import { formatSets, formatWeight } from './format';

export const ROTATION: Template['sessionType'][] = ['Upper A', 'Lower A', 'Upper B', 'Lower B'];
export const MAX_EXERCISES = 6;
/** Flagged exercises (stalled or going down) that turn the whole week into a lighter week. */
export const DELOAD_WEEK_AT = 3;
const STEP = 2.5;

export interface PlanDay {
  sessionType: Template['sessionType'];
  items: PlannedItem[];
  leftOut: { exerciseId: string; reason: string }[];
  /** Every lower-body exercise is paused: only exercises outside the region are left. */
  paused: boolean;
}

export interface Plan {
  days: PlanDay[];
  deloadWeek: boolean;
  deloadReason?: string;
}

export interface PlanInput {
  templates: Template[];
  workouts: Workout[];
  byId: Map<string, Exercise>;
  restrictions: Restriction[];
  today: string;
  settings?: CoachSettings;
}

/** The session after the last Upper/Lower workout ("Other" sessions don't move the rotation). */
export function nextSession(workouts: Workout[]): Template['sessionType'] {
  const last = sortChronological(workouts.filter((w) => w.status === 'done' && w.sessionType !== 'Other')).pop();
  if (!last) return 'Upper A';
  return ROTATION[(ROTATION.indexOf(last.sessionType as Template['sessionType']) + 1) % ROTATION.length];
}

function roundDown(kg: number): number {
  return Math.max(STEP, Math.floor(kg / STEP) * STEP);
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function planItem(
  item: TemplateItem,
  ex: Exercise | undefined,
  done: Workout[],
  restriction: Restriction | undefined,
  lighter: { reason: string } | null,
): PlannedItem {
  const sessions = sessionsFor(item.exerciseId, done, ex);
  const last = sessions[sessions.length - 1];
  const fromChat = last && done.find((w) => w.id === last.workoutId)?.note ? ' (Last time is from the chat and may be incomplete.)' : '';
  const range = `${item.repLow}–${item.repHigh}`;

  if (!last) {
    return ex?.bodyweight
      ? { ...item, targetWeight: 0, status: 'new', why: `Bodyweight: aim for ${range} reps.` }
      : { ...item, targetWeight: null, status: 'new', why: `First time: pick a weight you can lift for about ${item.repHigh - 2} good reps.` };
  }

  const lastText = formatSets(last.sets, ex);
  const top = last.topWeight;
  if (top === 0) {
    return { ...item, targetWeight: 0, status: restriction ? 'light' : 'normal', why: `Last time ${lastText}. Beat your reps, up to ${item.repHigh}.${fromChat}` };
  }
  if (restriction?.mode === 'light') {
    return { ...item, targetWeight: top, status: 'light', why: `Light only (your restriction): stay at ${formatWeight(top)} kg or lighter, no increase.${fromChat}` };
  }
  if (lighter) {
    return {
      ...item,
      sets: Math.max(1, item.sets - 1),
      targetWeight: roundDown(top * 0.9),
      status: 'deload',
      why: `Lighter session: ${lighter.reason}. About 90% of ${formatWeight(top)} kg and one set fewer, then build back up.${fromChat}`,
    };
  }
  const atTop = last.sets.filter((s) => s.weight === top);
  if (atTop.length >= Math.min(2, item.sets) && atTop.every((s) => s.reps >= item.repHigh)) {
    return { ...item, targetWeight: top + STEP, status: 'up', why: `Last time ${lastText}: every set reached ${item.repHigh}, so go up.${fromChat}` };
  }
  return { ...item, targetWeight: top, status: 'normal', why: `Last time ${lastText}. Same weight; add reps until every set reaches ${item.repHigh}.${fromChat}` };
}

export function generatePlan({ templates, workouts, byId, restrictions, today, settings = DEFAULT_COACH_SETTINGS }: PlanInput): Plan {
  const done = workouts.filter((w) => w.status === 'done');
  const findings = coach({ workouts: done, byId, restrictions, today, settings });
  const flagged = new Map<string, string>();
  for (const f of findings) {
    if (f.exerciseId && f.key.startsWith('stall-')) flagged.set(f.exerciseId, 'it has stalled');
    if (f.exerciseId && f.key.startsWith('drop-')) flagged.set(f.exerciseId, 'it has been going down');
  }
  const deloadWeek = flagged.size >= DELOAD_WEEK_AT;
  const deloadReason = deloadWeek ? `${plural(flagged.size, 'exercise')} stalled or going down, so this is a lighter week for everything` : undefined;
  const lowerPaused = restrictions.some((r) => r.scope === 'lower' && r.mode === 'paused');

  const start = ROTATION.indexOf(nextSession(done));
  const byType = new Map(templates.map((t) => [t.sessionType, t]));
  const days: PlanDay[] = [];

  for (let d = 0; d < settings.daysPerWeek; d++) {
    const sessionType = ROTATION[(start + d) % ROTATION.length];
    const template = byType.get(sessionType);
    const items: PlannedItem[] = [];
    const leftOut: PlanDay['leftOut'] = [];
    for (const item of template?.items ?? []) {
      const ex = byId.get(item.exerciseId);
      const restriction = restrictionFor(ex, restrictions);
      if (restriction?.mode === 'paused') { leftOut.push({ exerciseId: item.exerciseId, reason: 'paused by your restriction' }); continue; }
      if (items.length >= MAX_EXERCISES) { leftOut.push({ exerciseId: item.exerciseId, reason: `over your ${MAX_EXERCISES}-exercise cap` }); continue; }
      const own = flagged.get(item.exerciseId);
      const lighter = deloadWeek ? { reason: deloadReason! } : own ? { reason: `${ex?.name ?? item.exerciseId}: ${own}` } : null;
      items.push(planItem(item, ex, done, restriction, lighter));
    }
    const paused = sessionType.startsWith('Lower') && lowerPaused && items.every((i) => regionOf(byId.get(i.exerciseId)) !== 'lower');
    days.push({ sessionType, items, leftOut, paused });
  }
  return { days, deloadWeek, ...(deloadReason ? { deloadReason } : {}) };
}

/** The planned items for one session type, as they'd be used when starting that workout now. */
export function planFor(plan: Plan, sessionType: SessionType): PlannedItem[] | undefined {
  return plan.days.find((d) => d.sessionType === sessionType)?.items;
}
