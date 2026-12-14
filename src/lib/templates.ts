import type { Template } from './types';

/**
 * Starting templates for the user's 4-day Upper/Lower split (D9): at most 6 exercises a
 * session, built around the lifts in their Nov–Dec 2026 notes. All 8–12 reps, the same
 * range the coach uses for "ready to go up". The user can edit every session.
 */
export const DEFAULT_TEMPLATES: Template[] = [
  {
    sessionType: 'Upper A',
    items: [
      { exerciseId: 'incline-db-press', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'lat-pulldown', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'pec-deck', sets: 2, repLow: 8, repHigh: 12 },
      { exerciseId: 'single-arm-cable-row', sets: 2, repLow: 8, repHigh: 12 },
      { exerciseId: 'lateral-raise', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'triceps-pushdown', sets: 2, repLow: 8, repHigh: 12 },
    ],
  },
  {
    sessionType: 'Lower A',
    items: [
      { exerciseId: 'goblet-squat', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'single-leg-rdl', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'leg-curl', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'leg-extension', sets: 2, repLow: 8, repHigh: 12 },
      { exerciseId: 'lying-leg-raise', sets: 3, repLow: 8, repHigh: 12 },
    ],
  },
  {
    sessionType: 'Upper B',
    items: [
      { exerciseId: 'flat-db-press', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'chest-supported-row', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'db-shoulder-press', sets: 2, repLow: 8, repHigh: 12 },
      { exerciseId: 'rear-delt-fly', sets: 2, repLow: 8, repHigh: 12 },
      { exerciseId: 'db-curl', sets: 2, repLow: 8, repHigh: 12 },
      { exerciseId: 'overhead-triceps-extension', sets: 2, repLow: 8, repHigh: 12 },
    ],
  },
  {
    sessionType: 'Lower B',
    items: [
      { exerciseId: 'leg-press', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'rdl', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'glute-bridge', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'reverse-lunge', sets: 2, repLow: 8, repHigh: 12 },
      { exerciseId: 'calf-raise', sets: 3, repLow: 8, repHigh: 12 },
      { exerciseId: 'hanging-leg-raise', sets: 2, repLow: 8, repHigh: 12 },
    ],
  },
];
