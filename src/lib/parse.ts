/**
 * Quick-entry parser.
 *
 *   "bench 60x8, 60x8, 65x6"   -> bench: 60x8, 60x8, 65x6
 *   "60x8x3"                    -> three sets of 60x8
 *   "60x8, 8, 6"                -> a bare number repeats the previous weight: 60x8, 60x8, 60x6
 *   "bw x12" / "x12"            -> bodyweight, 12 reps
 *   "12.5kg × 10"               -> 12.5x10 ("kg", "×", "*" and spaces around x are accepted)
 */

export interface ParsedSet {
  /** null = no weight given (bare reps as the first set); the caller decides. */
  weight: number | null;
  reps: number;
}

export interface ParseResult {
  /** Text before the first set, e.g. "incline db". Empty if the line starts with a set. */
  exerciseQuery: string;
  sets: ParsedSet[];
  errors: string[];
}

const MAX_WEIGHT = 500;
const MAX_REPS = 1000; // also covers seconds / metres
const MAX_MULTIPLIER = 10;

const SET_TOKEN = /^(bw|\d+(?:\.\d+)?)?x(\d+)(?:x(\d+))?$/;
const BARE_NUMBER = /^\d+$/;

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[×*]/g, 'x')
    .replace(/(\d)\s*kgs?\b/g, '$1')
    .replace(/\bbw\s*x\s*(?=\d)/g, 'bwx')
    .replace(/(\d)\s*x\s*(?=\d)/g, '$1x')
    .replace(/(^|[\s,;])x\s+(?=\d)/g, '$1x')
    .trim();
}

function isSetToken(token: string): boolean {
  return SET_TOKEN.test(token) || BARE_NUMBER.test(token);
}

export function parseLine(text: string): ParseResult {
  const tokens = normalize(text).split(/[\s,;]+/).filter(Boolean);
  const errors: string[] = [];
  const sets: ParsedSet[] = [];

  let i = 0;
  const nameParts: string[] = [];
  while (i < tokens.length && !isSetToken(tokens[i])) {
    nameParts.push(tokens[i]);
    i++;
  }

  let previousWeight: number | null = null;
  for (; i < tokens.length; i++) {
    const token = tokens[i];
    const m = SET_TOKEN.exec(token);
    if (m) {
      const weight = m[1] === undefined ? 0 : m[1] === 'bw' ? 0 : Number(m[1]);
      const reps = Number(m[2]);
      const times = m[3] === undefined ? 1 : Number(m[3]);
      if (weight > MAX_WEIGHT) { errors.push(`"${token}": weight over ${MAX_WEIGHT} kg`); continue; }
      if (reps < 1 || reps > MAX_REPS) { errors.push(`"${token}": reps must be 1–${MAX_REPS}`); continue; }
      if (times < 1 || times > MAX_MULTIPLIER) { errors.push(`"${token}": up to ${MAX_MULTIPLIER} sets at once`); continue; }
      for (let k = 0; k < times; k++) sets.push({ weight, reps });
      previousWeight = weight;
    } else if (BARE_NUMBER.test(token)) {
      const reps = Number(token);
      if (reps < 1 || reps > MAX_REPS) { errors.push(`"${token}": reps must be 1–${MAX_REPS}`); continue; }
      sets.push({ weight: previousWeight, reps });
    } else {
      errors.push(`Couldn't read "${token}". Write sets like 60x8`);
    }
  }

  return { exerciseQuery: nameParts.join(' '), sets, errors };
}
