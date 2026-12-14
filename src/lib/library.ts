import type { Exercise } from './types';

/**
 * Built-in exercises: common upper/lower-body staples. Users can add their own.
 */
export const BUILT_IN_EXERCISES: Exercise[] = [
  // Chest
  { id: 'incline-db-press', name: 'Incline DB Press', muscles: ['chest', 'shoulders', 'triceps'], aliases: ['incline db', 'incline dumbbell press', 'incline press'], perHand: true },
  { id: 'flat-db-press', name: 'Flat DB Press', muscles: ['chest', 'triceps'], aliases: ['db bench', 'flat db', 'dumbbell bench press', 'flat press'], perHand: true },
  { id: 'bench-press', name: 'Barbell Bench Press', muscles: ['chest', 'triceps'], aliases: ['bench', 'bench press', 'bb bench'] },
  { id: 'incline-bench-press', name: 'Incline Barbell Press', muscles: ['chest', 'shoulders', 'triceps'], aliases: ['incline bench', 'incline bb'] },
  { id: 'chest-press-machine', name: 'Chest Press Machine', muscles: ['chest', 'triceps'], aliases: ['machine press', 'chest press'] },
  { id: 'pec-deck', name: 'Pec Deck', muscles: ['chest'], aliases: ['pec fly', 'peck deck', 'machine fly'] },
  { id: 'cable-fly-low-high', name: 'Low-to-High Cable Fly', muscles: ['chest'], aliases: ['low to high fly', 'low high cable fly'] },
  { id: 'cable-fly-decline', name: 'Decline Cable Fly', muscles: ['chest'], aliases: ['high to low fly', 'decline fly'] },
  { id: 'push-up', name: 'Push-up', muscles: ['chest', 'triceps'], aliases: ['pushup', 'push ups'], bodyweight: true },
  { id: 'dips', name: 'Dips', muscles: ['chest', 'triceps'], aliases: ['dip', 'chest dips'], bodyweight: true },

  // Back
  { id: 'lat-pulldown', name: 'Lat Pulldown', muscles: ['back', 'biceps'], aliases: ['pulldown', 'lat pull down'] },
  { id: 'single-arm-cable-row', name: 'Single-Arm Cable Row', muscles: ['back', 'biceps'], aliases: ['single arm row', 'one arm cable row', 'sa cable row'] },
  { id: 'seated-cable-row', name: 'Seated Cable Row', muscles: ['back', 'biceps'], aliases: ['cable row', 'seated row'] },
  { id: 'chest-supported-row', name: 'Chest-Supported Row', muscles: ['back', 'biceps'], aliases: ['chest supported row', 'cs row', 't bar row'] },
  { id: 'db-row', name: 'One-Arm DB Row', muscles: ['back', 'biceps'], aliases: ['db row', 'dumbbell row'], perHand: true },
  { id: 'pull-up', name: 'Pull-up', muscles: ['back', 'biceps'], aliases: ['pullup', 'chin up', 'chinup'], bodyweight: true },
  { id: 'hyperextension', name: 'Hyperextension', muscles: ['lower back', 'glutes', 'hamstrings'], aliases: ['hyper', 'back extension', 'hyperextensions'] },

  // Shoulders
  { id: 'db-shoulder-press', name: 'DB Shoulder Press', muscles: ['shoulders', 'triceps'], aliases: ['shoulder press', 'ohp', 'db ohp'], perHand: true },
  { id: 'lateral-raise', name: 'Lateral Raise', muscles: ['shoulders'], aliases: ['lat raise', 'side raise', 'side delt raise'], perHand: true },
  { id: 'cable-lateral-raise', name: 'Cable Lateral Raise', muscles: ['shoulders'], aliases: ['cable lat raise'] },
  { id: 'rear-delt-fly', name: 'Rear Delt Fly', muscles: ['shoulders', 'back'], aliases: ['reverse fly', 'rear delt', 'reverse pec deck'] },
  { id: 'face-pull', name: 'Face Pull', muscles: ['shoulders', 'back'], aliases: ['facepull'] },
  { id: 'plate-front-raise', name: 'Plate Front Raise', muscles: ['shoulders'], aliases: ['plate raise', 'front raise', 'plate rotation'] },

  // Arms
  { id: 'triceps-pushdown', name: 'Triceps Pushdown', muscles: ['triceps'], aliases: ['pushdown', 'tricep pushdown', 'rope pushdown'] },
  { id: 'overhead-triceps-extension', name: 'Overhead Triceps Extension', muscles: ['triceps'], aliases: ['overhead extension', 'oh tricep', 'overhead tricep'] },
  { id: 'db-curl', name: 'DB Curl', muscles: ['biceps'], aliases: ['curl', 'bicep curl', 'dumbbell curl'], perHand: true },
  { id: 'hammer-curl', name: 'Hammer Curl', muscles: ['biceps', 'forearms'], aliases: ['hammer'], perHand: true },
  { id: 'cable-curl', name: 'Cable Curl', muscles: ['biceps'], aliases: ['cable bicep curl'] },
  { id: 'preacher-curl', name: 'Preacher Curl', muscles: ['biceps'], aliases: ['preacher'] },

  // Legs
  { id: 'goblet-squat', name: 'Goblet Squat', muscles: ['quads', 'glutes'], aliases: ['goblet'] },
  { id: 'back-squat', name: 'Barbell Squat', muscles: ['quads', 'glutes'], aliases: ['squat', 'back squat', 'bb squat'] },
  { id: 'leg-press', name: 'Leg Press', muscles: ['quads', 'glutes'], aliases: ['legpress'] },
  { id: 'sumo-squat', name: 'Sumo Squat', muscles: ['adductors', 'glutes', 'quads'], aliases: ['sumo'] },
  { id: 'leg-extension', name: 'Leg Extension', muscles: ['quads'], aliases: ['leg ext', 'single leg extension', 'extensions'] },
  { id: 'leg-curl', name: 'Leg Curl', muscles: ['hamstrings'], aliases: ['ham curl', 'lying leg curl', 'seated leg curl', 'hamstring curl'] },
  { id: 'rdl', name: 'Romanian Deadlift', muscles: ['hamstrings', 'glutes'], aliases: ['rdl', 'romanian'] },
  { id: 'single-leg-rdl', name: 'Single-Leg Deadlift (KB/DB)', muscles: ['hamstrings', 'glutes'], aliases: ['single leg rdl', 'sl rdl', 'single leg deadlift', 'kb single leg deadlift'] },
  { id: 'hip-thrust', name: 'Hip Thrust', muscles: ['glutes', 'hamstrings'], aliases: ['hip thrusts', 'barbell hip thrust'] },
  { id: 'glute-bridge', name: 'Glute Bridge', muscles: ['glutes', 'hamstrings'], aliases: ['glute bridges', 'bridge', 'weighted glute bridge'] },
  { id: 'reverse-lunge', name: 'Reverse Lunge', muscles: ['quads', 'glutes'], aliases: ['lunge', 'lunges'], perHand: true },
  { id: 'hip-adduction', name: 'Hip Adduction Machine', muscles: ['adductors'], aliases: ['adduction', 'adductor machine', 'inner thigh'] },
  { id: 'calf-raise', name: 'Calf Raise', muscles: ['calves'], aliases: ['calves', 'standing calf raise'] },

  // Core and carries
  { id: 'lying-leg-raise', name: 'Lying Leg Raise', muscles: ['abs'], aliases: ['leg raise', 'leg raises'], bodyweight: true },
  { id: 'hanging-leg-raise', name: 'Hanging Leg Raise', muscles: ['abs'], aliases: ['hanging raise'], bodyweight: true },
  { id: 'cable-crunch', name: 'Cable Crunch', muscles: ['abs'], aliases: ['crunch'] },
  { id: 'plank', name: 'Plank', muscles: ['abs'], aliases: ['planks'], bodyweight: true, repUnit: 'sec' },
  { id: 'farmers-carry', name: "Farmer's Carry", muscles: ['forearms'], aliases: ['farmers carry', 'farmer carry', 'farmers walk'], perHand: true, repUnit: 'm' },
];
