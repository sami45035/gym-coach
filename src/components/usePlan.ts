import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { allExercises, finishedWorkouts, getTemplates, listRestrictions, localDate } from '../lib/db';
import { generatePlan, type Plan } from '../lib/plan';
import { getCoachSettings } from '../lib/settings';
import type { Exercise, Template } from '../lib/types';

export interface PlanData {
  plan: Plan;
  templates: Template[];
  library: Exercise[];
  byId: Map<string, Exercise>;
}

/** The live plan: re-drafted whenever workouts, templates or restrictions change. `version` re-reads the settings. */
export function usePlan(version = 0): PlanData | undefined {
  const data = useLiveQuery(async () => {
    const [workouts, library, restrictions, templates] = await Promise.all([finishedWorkouts(), allExercises(), listRestrictions(), getTemplates()]);
    return { workouts, library, restrictions, templates };
  }, []);
  return useMemo(() => {
    if (!data) return undefined;
    const byId = new Map(data.library.map((e) => [e.id, e]));
    const plan = generatePlan({ ...data, byId, today: localDate(), settings: getCoachSettings() });
    return { plan, templates: data.templates, library: data.library, byId };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, version]);
}
