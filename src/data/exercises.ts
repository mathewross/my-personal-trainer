// Exercise library. `pattern` groups exercises that can substitute for each other.
// `equipment` lists everything needed; an exercise is available when you own all of it.

export type EquipmentId =
  | 'barbell'
  | 'squat_rack'
  | 'flat_bench'
  | 'incline_bench'
  | 'dumbbells'
  | 'ez_bar'
  | 'cable_station'
  | 'lat_pulldown'
  | 'pullup_bar'
  | 'assisted_pullup'
  | 'leg_press'
  | 'hack_squat'
  | 'smith_machine'
  | 'chest_press_machine'
  | 'row_machine'
  | 'lateral_raise_machine'
  | 'seated_leg_curl'
  | 'lying_leg_curl'
  | 'back_extension'
  | 'hip_thrust_bench'
  | 'bands';

export const EQUIPMENT: { id: EquipmentId; label: string }[] = [
  { id: 'barbell', label: 'Barbell + plates' },
  { id: 'squat_rack', label: 'Squat rack' },
  { id: 'flat_bench', label: 'Flat bench' },
  { id: 'incline_bench', label: 'Adjustable / incline bench' },
  { id: 'dumbbells', label: 'Dumbbells' },
  { id: 'ez_bar', label: 'EZ bar' },
  { id: 'cable_station', label: 'Cable station' },
  { id: 'lat_pulldown', label: 'Lat pulldown' },
  { id: 'pullup_bar', label: 'Pull-up bar' },
  { id: 'assisted_pullup', label: 'Assisted pull-up/dip machine' },
  { id: 'leg_press', label: 'Leg press' },
  { id: 'hack_squat', label: 'Hack squat machine' },
  { id: 'smith_machine', label: 'Smith machine' },
  { id: 'chest_press_machine', label: 'Chest press machine' },
  { id: 'row_machine', label: 'Row machine (seated / chest-supported)' },
  { id: 'lateral_raise_machine', label: 'Lateral raise machine' },
  { id: 'seated_leg_curl', label: 'Seated leg curl' },
  { id: 'lying_leg_curl', label: 'Lying leg curl' },
  { id: 'back_extension', label: '45° back extension' },
  { id: 'hip_thrust_bench', label: 'Hip thrust setup' },
  { id: 'bands', label: 'Resistance bands' },
];

export type Pattern =
  | 'squat'
  | 'hinge'
  | 'horizontal_press'
  | 'incline_press'
  | 'vertical_pull'
  | 'row'
  | 'lateral_raise'
  | 'biceps'
  | 'triceps'
  | 'hamstring_curl';

export const PATTERN_LABEL: Record<Pattern, string> = {
  squat: 'Quads & glutes',
  hinge: 'Hamstrings & glutes (hinge)',
  horizontal_press: 'Chest',
  incline_press: 'Upper chest',
  vertical_pull: 'Lats (vertical pull)',
  row: 'Upper back (row)',
  lateral_raise: 'Side delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  hamstring_curl: 'Hamstrings (curl)',
};

export interface Exercise {
  id: string;
  name: string;
  pattern: Pattern;
  equipment: EquipmentId[];
  /** Smallest sensible load jump in kg. */
  increment: number;
  cue?: string;
}

const ex = (
  id: string,
  name: string,
  pattern: Pattern,
  equipment: EquipmentId[],
  increment = 2.5,
  cue?: string
): Exercise => ({ id, name, pattern, equipment, increment, cue });

export const EXERCISES: Exercise[] = [
  // Squat
  ex('squat', 'Barbell squat', 'squat', ['barbell', 'squat_rack'], 2.5, 'Main quad and glute exercise.'),
  ex('leg_press', 'Leg press', 'squat', ['leg_press'], 5),
  ex('goblet_squat', 'Goblet squat', 'squat', ['dumbbells'], 2),
  ex('hack_squat', 'Hack squat machine', 'squat', ['hack_squat'], 5),
  ex('split_squat', 'Split squat', 'squat', ['dumbbells'], 2),
  // Hinge
  ex('rdl', 'Romanian deadlift', 'hinge', ['barbell'], 2.5, 'Hinge at the hips; keep the bar close to your legs.'),
  ex('db_rdl', 'Dumbbell Romanian deadlift', 'hinge', ['dumbbells'], 2),
  ex('hip_thrust', 'Barbell hip thrust', 'hinge', ['barbell', 'hip_thrust_bench'], 2.5, 'More glute-focused.'),
  ex('back_extension', '45° back extension', 'hinge', ['back_extension'], 2.5, 'Controlled, hip-driven.'),
  // Chest
  ex('bench', 'Bench press', 'horizontal_press', ['barbell', 'flat_bench'], 2.5, 'Main chest press.'),
  ex('machine_chest_press', 'Machine chest press', 'horizontal_press', ['chest_press_machine'], 2.5),
  ex('db_bench', 'Dumbbell flat bench press', 'horizontal_press', ['dumbbells', 'flat_bench'], 2),
  ex('push_up', 'Push-ups', 'horizontal_press', [], 0, 'Add load or elevate feet if needed.'),
  // Upper chest
  ex('incline_db_press', 'Incline dumbbell press', 'incline_press', ['dumbbells', 'incline_bench'], 2, 'Shallow incline, roughly 15–30°.'),
  ex('incline_bench', 'Incline barbell bench press', 'incline_press', ['barbell', 'incline_bench'], 2.5),
  ex('incline_machine_press', 'Incline machine chest press', 'incline_press', ['chest_press_machine'], 2.5),
  ex('smith_incline', 'Low-incline Smith machine press', 'incline_press', ['smith_machine', 'incline_bench'], 2.5),
  // Vertical pull
  ex('pull_up', 'Pull-ups', 'vertical_pull', ['pullup_bar'], 0, 'Use a band or assisted machine if needed. Keep reps controlled.'),
  ex('assisted_pull_up', 'Assisted pull-up machine', 'vertical_pull', ['assisted_pullup'], 2.5),
  ex('lat_pulldown', 'Lat pulldown', 'vertical_pull', ['lat_pulldown'], 2.5, 'Comfortable grip; control the stretch and pull.'),
  ex('neutral_pulldown', 'Neutral-grip lat pulldown', 'vertical_pull', ['lat_pulldown'], 2.5),
  ex('single_arm_pulldown', 'Single-arm cable pulldown', 'vertical_pull', ['cable_station'], 2.5),
  // Row
  ex('seated_cable_row', 'Seated cable row', 'row', ['cable_station'], 2.5, 'Pull with the back, without excessive body swing.'),
  ex('chest_supported_row', 'Chest-supported row', 'row', ['dumbbells', 'incline_bench'], 2, 'Chest supported to reduce lower-back fatigue.'),
  ex('machine_row', 'Chest-supported machine row', 'row', ['row_machine'], 2.5),
  ex('one_arm_db_row', 'One-arm dumbbell row', 'row', ['dumbbells', 'flat_bench'], 2),
  // Lateral raise
  ex('db_lateral_raise', 'Dumbbell lateral raise', 'lateral_raise', ['dumbbells'], 1, 'Controlled motion; avoid swinging.'),
  ex('cable_lateral_raise', 'Cable lateral raise', 'lateral_raise', ['cable_station'], 1),
  ex('machine_lateral_raise', 'Lateral raise machine', 'lateral_raise', ['lateral_raise_machine'], 2.5),
  // Biceps
  ex('db_curl', 'Dumbbell bicep curl', 'biceps', ['dumbbells'], 1),
  ex('cable_curl', 'Cable bicep curl', 'biceps', ['cable_station'], 2.5),
  ex('ez_curl', 'EZ-bar curl', 'biceps', ['ez_bar'], 2.5),
  ex('hammer_curl', 'Hammer curl', 'biceps', ['dumbbells'], 1),
  ex('incline_db_curl', 'Incline dumbbell curl', 'biceps', ['dumbbells', 'incline_bench'], 1),
  // Triceps
  ex('rope_pushdown', 'Rope tricep pushdown', 'triceps', ['cable_station'], 2.5),
  ex('bar_pushdown', 'Straight-bar pushdown', 'triceps', ['cable_station'], 2.5),
  ex('single_arm_pushdown', 'Single-arm cable pushdown', 'triceps', ['cable_station'], 1),
  ex('assisted_dip', 'Assisted dip machine', 'triceps', ['assisted_pullup'], 2.5, 'Only if shoulders feel comfortable.'),
  ex('overhead_cable_ext', 'Overhead cable tricep extension', 'triceps', ['cable_station'], 2.5),
  ex('db_overhead_ext', 'Dumbbell overhead tricep extension', 'triceps', ['dumbbells'], 1),
  ex('lying_ez_ext', 'Lying EZ-bar tricep extension', 'triceps', ['ez_bar', 'flat_bench'], 2.5, 'If comfortable on the elbows.'),
  // Hamstring curl
  ex('leg_curl', 'Leg curl machine', 'hamstring_curl', ['seated_leg_curl'], 2.5),
  ex('lying_leg_curl', 'Lying leg curl', 'hamstring_curl', ['lying_leg_curl'], 2.5),
  ex('slider_curl', 'Slider / towel hamstring curl', 'hamstring_curl', [], 0, 'If no machine is available.'),
];

export const EXERCISE_BY_ID: Record<string, Exercise> = Object.fromEntries(
  EXERCISES.map((e) => [e.id, e])
);

export const isAvailable = (e: Exercise, owned: EquipmentId[]) =>
  e.equipment.every((q) => owned.includes(q));

/** Same-pattern alternatives, available ones first. */
export function alternativesFor(id: string, owned: EquipmentId[]) {
  const base = EXERCISE_BY_ID[id];
  if (!base) return [];
  return EXERCISES.filter((e) => e.pattern === base.pattern && e.id !== id).sort(
    (a, b) => Number(isAvailable(b, owned)) - Number(isAvailable(a, owned))
  );
}
