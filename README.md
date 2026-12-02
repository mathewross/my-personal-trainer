# My Personal Trainer

A simple, mobile-first training app that combines lifting and running, with AI coaching planned.

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
```

It's an installable web app (PWA): open it in Chrome on Android, then choose "Add to Home screen".

## Phase 1 (done)
- Two-day full-body programme (Workout A / B) seeded from the starting plan.
- Workout logger: weights and reps prefilled from last time, a double-progression hint (when to add weight), and a rest timer that vibrates.
- "Alternative" button on every exercise: same muscle group, sorted by what your gym has.
- Gym equipment checklist; exercises you can't do are auto-swapped.
- Weekly plan built from your available days (lifts spread out, the remaining days become runs).
- Manual run log with pace, type, effort (RPE) and weekly distance chart.
- Progress: estimated 1RM trend per exercise, workout history.
- Data is stored on the device, with JSON export/import as a backup.

## Roadmap
- **Phase 2:** hosted backend (Supabase) so data syncs. Run import (Strava bulk export / Garmin FIT files). Check-ins with body weight and private photos.
- **Phase 3:** AI coaching. An MCP server exposes this app's data to Claude, plus a curated research library (with citations) behind the recommendations.
