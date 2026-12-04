// Start/end photos from Free Exercise DB (github.com/yuhonas/free-exercise-db), released into the public domain (Unlicense).
// Files live in public/ex as <name>_0.webp (start) and <name>_1.webp (end).
const IMAGES: Record<string, string> = {
  squat: 'Barbell_Squat',
  leg_press: 'Leg_Press',
  goblet_squat: 'Goblet_Squat',
  hack_squat: 'Hack_Squat',
  split_squat: 'Split_Squat_with_Dumbbells',
  rdl: 'Romanian_Deadlift',
  db_rdl: 'Stiff-Legged_Dumbbell_Deadlift',
  hip_thrust: 'Barbell_Hip_Thrust',
  back_extension: 'Hyperextensions_Back_Extensions',
  bench: 'Barbell_Bench_Press_-_Medium_Grip',
  machine_chest_press: 'Leverage_Chest_Press',
  db_bench: 'Dumbbell_Bench_Press',
  push_up: 'Pushups',
  incline_db_press: 'Incline_Dumbbell_Press',
  incline_bench: 'Barbell_Incline_Bench_Press_-_Medium_Grip',
  incline_machine_press: 'Leverage_Incline_Chest_Press',
  smith_incline: 'Smith_Machine_Incline_Bench_Press',
  pull_up: 'Pullups',
  assisted_pull_up: 'Pullups',
  lat_pulldown: 'Wide-Grip_Lat_Pulldown',
  neutral_pulldown: 'V-Bar_Pulldown',
  single_arm_pulldown: 'One_Arm_Lat_Pulldown',
  seated_cable_row: 'Seated_Cable_Rows',
  chest_supported_row: 'Dumbbell_Incline_Row',
  machine_row: 'Leverage_Iso_Row',
  one_arm_db_row: 'One-Arm_Dumbbell_Row',
  db_lateral_raise: 'Side_Lateral_Raise',
  cable_lateral_raise: 'Cable_Seated_Lateral_Raise',
  db_curl: 'Dumbbell_Bicep_Curl',
  cable_curl: 'Standing_Biceps_Cable_Curl',
  ez_curl: 'EZ-Bar_Curl',
  hammer_curl: 'Hammer_Curls',
  incline_db_curl: 'Incline_Dumbbell_Curl',
  rope_pushdown: 'Triceps_Pushdown_-_Rope_Attachment',
  bar_pushdown: 'Triceps_Pushdown',
  single_arm_pushdown: 'Cable_One_Arm_Tricep_Extension',
  assisted_dip: 'Dips_-_Triceps_Version',
  overhead_cable_ext: 'Cable_Rope_Overhead_Triceps_Extension',
  db_overhead_ext: 'Standing_Dumbbell_Triceps_Extension',
  lying_ez_ext: 'EZ-Bar_Skullcrusher',
  leg_curl: 'Seated_Leg_Curl',
  lying_leg_curl: 'Lying_Leg_Curls',
  slider_curl: 'Platform_Hamstring_Slides',
};

export function exerciseFrames(id: string): [string, string] | null {
  const n = IMAGES[id];
  return n ? [`ex/${n}_0.webp`, `ex/${n}_1.webp`] : null;
}

export const watchHowUrl = (name: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} proper form`)}`;
