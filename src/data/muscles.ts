import { EXERCISE_BY_ID, type Pattern } from './exercises';

export type MuscleId =
  | 'chest' | 'front_delts' | 'side_delts' | 'rear_delts' | 'traps' | 'lats' | 'upper_back' | 'lower_back'
  | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'glutes' | 'quads' | 'hamstrings' | 'calves';

export interface Muscle {
  id: MuscleId;
  label: string;
  /** Major muscles the app expects a programme to train directly; used by volume insights. */
  major: boolean;
}

export const MUSCLES: Muscle[] = [
  { id: 'chest', label: 'Chest', major: true },
  { id: 'front_delts', label: 'Front delts', major: false },
  { id: 'side_delts', label: 'Side delts', major: true },
  { id: 'rear_delts', label: 'Rear delts', major: false },
  { id: 'traps', label: 'Traps', major: false },
  { id: 'lats', label: 'Lats', major: true },
  { id: 'upper_back', label: 'Upper back', major: true },
  { id: 'lower_back', label: 'Lower back', major: false },
  { id: 'biceps', label: 'Biceps', major: true },
  { id: 'triceps', label: 'Triceps', major: true },
  { id: 'forearms', label: 'Forearms', major: false },
  { id: 'abs', label: 'Abs', major: false },
  { id: 'glutes', label: 'Glutes', major: true },
  { id: 'quads', label: 'Quads', major: true },
  { id: 'hamstrings', label: 'Hamstrings', major: true },
  { id: 'calves', label: 'Calves', major: false },
];

export const MUSCLE_BY_ID = Object.fromEntries(MUSCLES.map((m) => [m.id, m])) as Record<MuscleId, Muscle>;

type Credit = Partial<Record<MuscleId, number>>;

/**
 * Fractional set credit: 1 for the target muscle, ~0.5 for meaningful synergists, ~0.25 for
 * minor involvement. Counting indirect work at a fraction follows the convention used in the
 * volume literature (e.g. Schoenfeld 2017).
 */
const PATTERN_MUSCLES: Record<Pattern, Credit> = {
  squat: { quads: 1, glutes: 0.5 },
  hinge: { hamstrings: 1, glutes: 1, lower_back: 0.5 },
  horizontal_press: { chest: 1, triceps: 0.5, front_delts: 0.5 },
  incline_press: { chest: 1, front_delts: 0.75, triceps: 0.5 },
  vertical_pull: { lats: 1, biceps: 0.5, upper_back: 0.25 },
  row: { upper_back: 1, lats: 0.5, rear_delts: 0.5, biceps: 0.5 },
  lateral_raise: { side_delts: 1, traps: 0.25 },
  biceps: { biceps: 1, forearms: 0.25 },
  triceps: { triceps: 1 },
  hamstring_curl: { hamstrings: 1, calves: 0.25 },
};

const EXERCISE_MUSCLES: Record<string, Credit> = {
  split_squat: { quads: 1, glutes: 0.75 },
  hip_thrust: { glutes: 1, hamstrings: 0.25 },
  back_extension: { lower_back: 1, glutes: 0.5, hamstrings: 0.5 },
  hammer_curl: { biceps: 1, forearms: 0.5 },
  assisted_dip: { triceps: 1, chest: 0.5, front_delts: 0.25 },
  push_up: { chest: 1, triceps: 0.5, front_delts: 0.5, abs: 0.25 },
  squat: { quads: 1, glutes: 0.5, lower_back: 0.25 },
  rdl: { hamstrings: 1, glutes: 1, lower_back: 0.5, forearms: 0.25 },
  one_arm_db_row: { upper_back: 1, lats: 0.75, rear_delts: 0.5, biceps: 0.5 },
};

export function musclesFor(exerciseId: string): Credit {
  const ex = EXERCISE_BY_ID[exerciseId];
  if (!ex) return {};
  return EXERCISE_MUSCLES[exerciseId] ?? PATTERN_MUSCLES[ex.pattern];
}

export const primaryMuscles = (exerciseId: string) =>
  (Object.entries(musclesFor(exerciseId)) as [MuscleId, number][]).filter(([, w]) => w >= 1).map(([m]) => m);
export const secondaryMuscles = (exerciseId: string) =>
  (Object.entries(musclesFor(exerciseId)) as [MuscleId, number][]).filter(([, w]) => w < 1).map(([m]) => m);

/** Weekly hard-set bands (Schoenfeld 2017; Baz-Valle 2022). */
export const ZONES = { maintain: 4, growth: 10, high: 20 } as const;

export type Zone = 'none' | 'low' | 'maintain' | 'growth' | 'high';
export function zoneFor(sets: number): Zone {
  if (sets < 0.5) return 'none';
  if (sets < ZONES.maintain) return 'low';
  if (sets < ZONES.growth) return 'maintain';
  if (sets <= ZONES.high) return 'growth';
  return 'high';
}
export const ZONE_LABEL: Record<Zone, string> = {
  none: 'Not trained',
  low: 'Low',
  maintain: 'Maintenance',
  growth: 'Growth zone',
  high: 'Very high',
};
