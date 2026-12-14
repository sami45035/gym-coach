import { DEFAULT_COACH_SETTINGS, type CoachSettings } from './coach';

const REST_KEY = 'gym-coach:rest-seconds';
export const REST_CHOICES = [60, 90, 120, 180];

export function getRestSeconds(): number {
  const v = Number(localStorage.getItem(REST_KEY));
  return REST_CHOICES.includes(v) ? v : 90;
}

export function setRestSeconds(v: number): void {
  localStorage.setItem(REST_KEY, String(v));
}


const COACH_KEY = 'gym-coach:coach-settings';

export function getCoachSettings(): CoachSettings {
  try {
    const v = JSON.parse(localStorage.getItem(COACH_KEY) ?? '{}') as Partial<CoachSettings>;
    return {
      daysPerWeek: [2, 3, 4, 5, 6].includes(v.daysPerWeek!) ? v.daysPerWeek! : DEFAULT_COACH_SETTINGS.daysPerWeek,
      repTop: [8, 10, 12, 15].includes(v.repTop!) ? v.repTop! : DEFAULT_COACH_SETTINGS.repTop,
      stallWeeks: [2, 3, 4].includes(v.stallWeeks!) ? v.stallWeeks! : DEFAULT_COACH_SETTINGS.stallWeeks,
    };
  } catch {
    return DEFAULT_COACH_SETTINGS;
  }
}

export function setCoachSettings(s: CoachSettings): void {
  localStorage.setItem(COACH_KEY, JSON.stringify(s));
}
