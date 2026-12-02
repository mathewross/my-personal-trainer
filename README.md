# My Personal Trainer

A simple, mobile-first training app that combines lifting and running, with AI coaching planned.

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
```

It's an installable web app (PWA): open it in Chrome on Android, then choose "Add to Home screen".

## Features
- **Workouts:** your A/B programme. The logger prefills from last time, gives double-progression hints and has a rest timer. Each exercise has an "Alternative" swap based on your gym's equipment, and you can edit the plan.
- **Schedule:** a weekly layout built from your available days. Lifts are spread out and the remaining days are runs. Missed sessions roll over instead of doubling up.
- **Runs:** manual logging, or import from Strava's archive (.zip/activities.csv), Garmin's data export (.zip), or single .fit/.gpx/.tcx files. Duplicates are skipped.
- **Progress:** strength trends (estimated 1RM) and workout history. Check-ins record weight, waist, sleep/energy/stress/soreness, notes and front/side/back photos, with a photo comparison.
- **Coach (built in):** a rules engine that reviews consistency, stalls, loads that are too heavy, weekly sets per muscle, the 80/20 running split, mileage spikes, run→leg-day interference, weight trend vs goal, protein, recovery, programme age and check-ins due. Every rule cites the research library.
- **Coach (Claude):** shares a "coach pack" (all of the above plus the coach log as memory) into your Claude project. You paste Claude's reply back, review the changes, then import. Imports update the plan, run targets, focus, the next check-in date and the coach log.

All data, including photos, stays on your device. There's no server. Use Settings → Export backup now and then.

Live app: https://mathewross.github.io/my-personal-trainer/

## Deploying
Every push to `main` builds and publishes to GitHub Pages (Settings → Pages → Source: GitHub Actions). To redeploy manually: Actions tab → "Deploy to GitHub Pages" in the left sidebar → "Run workflow" (top right of the run list).
