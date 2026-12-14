export type Muscle =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'forearms'
  | 'quads' | 'hamstrings' | 'glutes' | 'adductors' | 'calves' | 'abs' | 'lower back';

export const MUSCLES: Muscle[] = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms',
  'quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'abs', 'lower back',
];

export const LOWER_BODY: Muscle[] = ['quads', 'hamstrings', 'glutes', 'adductors', 'calves'];

/** What the number after "x" counts. */
export type RepUnit = 'reps' | 'sec' | 'm';

export interface Exercise {
  id: string;
  name: string;
  /** Muscles that count as hard sets for this exercise. */
  muscles: Muscle[];
  aliases: string[];
  /** Logged without added weight (weight 0 = bodyweight). */
  bodyweight?: boolean;
  /** True when weights are per hand (dumbbells, kettlebells). Shown as a hint only. */
  perHand?: boolean;
  repUnit?: RepUnit;
  custom?: boolean;
}

export interface LoggedSet {
  /** kg; 0 = bodyweight only. */
  weight: number;
  reps: number;
}

export interface Entry {
  exerciseId: string;
  sets: LoggedSet[];
  note?: string;
}

export type SessionType = 'Upper A' | 'Upper B' | 'Lower A' | 'Lower B' | 'Other';
export const SESSION_TYPES: SessionType[] = ['Upper A', 'Upper B', 'Lower A', 'Lower B', 'Other'];

export interface Workout {
  id?: number;
  /** Local calendar date, yyyy-mm-dd. */
  date: string;
  sessionType: SessionType;
  entries: Entry[];
  /** Denormalized for the "last time" lookup index. */
  exerciseIds: string[];
  status: 'active' | 'done';
  startedAt: number;
  finishedAt?: number;
  note?: string;
  /** Targets from the plan this workout was started from (Phase 4). */
  plan?: PlannedItem[];
}

/** One exercise slot in a session template. */
export interface TemplateItem {
  exerciseId: string;
  sets: number;
  repLow: number;
  repHigh: number;
}

export interface Template {
  sessionType: Exclude<SessionType, 'Other'>;
  items: TemplateItem[];
}

export interface PlannedItem extends TemplateItem {
  /** kg; null = no history yet, the user picks. 0 = bodyweight. */
  targetWeight: number | null;
  /** Why this target, in plain words. */
  why: string;
  status: 'normal' | 'up' | 'light' | 'deload' | 'new';
}

/**
 * Set by the user from what their physio/doctor said. The app gives no medical advice:
 * it only stops suggesting progress (light) or leaves exercises out (paused).
 */
export type RestrictionScope = 'lower' | 'upper' | 'exercise';
export type RestrictionMode = 'paused' | 'light';

export interface Restriction {
  id?: number;
  scope: RestrictionScope;
  /** Only for scope 'exercise'. */
  exerciseId?: string;
  mode: RestrictionMode;
  note?: string;
  createdAt: number;
}

/** Muscles that put an exercise in the "lower body" region for restrictions. */
export const LOWER_REGION: Muscle[] = ['quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'lower back'];
export const UPPER_REGION: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms'];
