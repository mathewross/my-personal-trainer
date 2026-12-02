import type { WorkoutTemplate } from '../types';

// Seed programme: two-day full body, emphasis on upper body, shoulders and arms.
const BIG = 150; // 2–3 min rest on big lifts
const SMALL = 75; // 60–90 s on accessories

export const SEED_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'A',
    name: 'Workout A',
    focus: 'Squat, chest & back',
    items: [
      { exerciseId: 'squat', sets: 3, repMin: 8, repMax: 10, restSec: BIG },
      { exerciseId: 'bench', sets: 3, repMin: 6, repMax: 10, restSec: BIG },
      { exerciseId: 'pull_up', sets: 3, repMin: 5, repMax: 8, restSec: BIG },
      { exerciseId: 'seated_cable_row', sets: 3, repMin: 8, repMax: 12, restSec: BIG },
      { exerciseId: 'db_lateral_raise', sets: 3, repMin: 12, repMax: 20, restSec: SMALL },
      { exerciseId: 'db_curl', sets: 2, repMin: 10, repMax: 15, restSec: SMALL },
      { exerciseId: 'rope_pushdown', sets: 2, repMin: 10, repMax: 15, restSec: SMALL },
    ],
  },
  {
    id: 'B',
    name: 'Workout B',
    focus: 'Hinge, upper chest & shoulders',
    items: [
      { exerciseId: 'rdl', sets: 3, repMin: 8, repMax: 10, restSec: BIG },
      { exerciseId: 'incline_db_press', sets: 3, repMin: 8, repMax: 12, restSec: BIG },
      { exerciseId: 'lat_pulldown', sets: 3, repMin: 8, repMax: 12, restSec: BIG },
      { exerciseId: 'chest_supported_row', sets: 2, repMin: 10, repMax: 12, restSec: BIG },
      { exerciseId: 'db_lateral_raise', sets: 3, repMin: 12, repMax: 20, restSec: SMALL },
      { exerciseId: 'leg_curl', sets: 2, repMin: 10, repMax: 15, restSec: SMALL },
      { exerciseId: 'cable_curl', sets: 2, repMin: 10, repMax: 15, restSec: SMALL },
      { exerciseId: 'overhead_cable_ext', sets: 2, repMin: 10, repMax: 15, restSec: SMALL },
    ],
  },
];
