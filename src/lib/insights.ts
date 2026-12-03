import type { AppState, Run, Session } from '../types';
import { EXERCISE_BY_ID } from '../data/exercises';
import { MUSCLES, MUSCLE_BY_ID, ZONES } from '../data/muscles';
import { muscleTarget, score, weeklyMuscleSets } from './stats';
import { allWeights } from './weight';
import { weeklyPlan } from './coach';

export type Level = 'good' | 'info' | 'warn';
export type Area = 'lifting' | 'running' | 'body' | 'recovery' | 'consistency';

export interface Insight {
  id: string;
  level: Level;
  area: Area;
  title: string;
  detail: string;
  refs: string[];
}

const DAY = 86400000;
const list = (xs: string[], n = 3) => (xs.length > n ? `${xs.slice(0, n).join(', ')} +${xs.length - n} more` : xs.join(', '));
const daysAgo = (iso: string, now: number) => (now - new Date(iso).getTime()) / DAY;

export type GoalKind = 'gain' | 'lose' | 'maintain';
export function goalKind(goals: string): GoalKind {
  const g = goals.toLowerCase();
  if (/lose|cut|fat loss|lean out|drop weight|weight loss/.test(g)) return 'lose';
  if (/build|gain|muscle|bulk|bigger|size/.test(g)) return 'gain';
  return 'maintain';
}

/** Average weekly sets per muscle (4 weeks), as labelled rows; minor muscles only when trained. */
export function weeklySetsPerMuscle(sessions: Session[], now: number, weeks = 4) {
  const sets = weeklyMuscleSets(sessions, now, weeks);
  return MUSCLES.filter((m) => m.major || sets[m.id] > 0).map((m) => ({ id: m.id, muscle: m.label.toLowerCase(), sets: sets[m.id] }));
}

const isHardRun = (r: Run) => r.type === 'tempo' || r.type === 'intervals' || r.type === 'race' || (r.effort ?? 0) >= 7;

export function runLoad(runs: Run[], now: number) {
  const km = (from: number, to: number) => runs.filter((r) => { const d = daysAgo(r.date, now); return d >= from && d < to; }).reduce((a, r) => a + r.distanceKm, 0);
  const acute = km(0, 7);
  const chronic = km(0, 28) / 4;
  return { acute, chronic, ratio: chronic > 0 ? acute / chronic : undefined };
}

export function weightTrend(state: AppState, now: number) {
  // Regression over every weigh-in in the last 8 weeks (daily readings make this far less noisy).
  const pts = allWeights(state).filter((w) => daysAgo(w.date, now) <= 56).map((w) => ({ t: new Date(w.date).getTime() / DAY, w: w.kg }));
  if (pts.length < 2 || pts[pts.length - 1].t - pts[0].t < 10) return undefined;
  const n = pts.length;
  const mt = pts.reduce((a, p) => a + p.t, 0) / n, mw = pts.reduce((a, p) => a + p.w, 0) / n;
  const slope = pts.reduce((a, p) => a + (p.t - mt) * (p.w - mw), 0) / pts.reduce((a, p) => a + (p.t - mt) ** 2, 0);
  const perWeekKg = slope * 7;
  const recent = pts.filter((p) => p.t > now / DAY - 7);
  const latest = recent.length ? recent.reduce((a, p) => a + p.w, 0) / recent.length : pts[n - 1].w;
  return { perWeekKg, perWeekPct: (perWeekKg / mw) * 100, latest: Math.round(latest * 10) / 10, readings: n };
}

export function analyze(state: AppState, now = Date.now()): Insight[] {
  const out: Insight[] = [];
  const sessions = state.sessions.filter((s) => s.finished);
  const runs = state.runs;
  const plan = weeklyPlan(state);
  const goal = goalKind(state.profile.goals);

  // ---------- Consistency ----------
  const plannedPerWeek = plan.filter((p) => p.kind !== 'rest').length;
  const done14 = sessions.filter((s) => daysAgo(s.date, now) <= 14).length + runs.filter((r) => daysAgo(r.date, now) <= 14).length;
  if (sessions.length + runs.length > 0 && plannedPerWeek > 0) {
    const pct = done14 / (plannedPerWeek * 2);
    if (pct >= 0.9) out.push({ id: 'adherence', level: 'good', area: 'consistency', title: 'Consistency is excellent', detail: `${done14} sessions in the last 2 weeks against ${plannedPerWeek * 2} planned. Consistency is the biggest driver of progress.`, refs: [] });
    else if (pct < 0.6) out.push({ id: 'adherence', level: 'info', area: 'consistency', title: 'Fewer sessions than planned', detail: `${done14} of ${plannedPerWeek * 2} planned sessions in the last 2 weeks. If that's your realistic week right now, reduce your available days in Me. A plan you can actually complete beats a bigger one you can't.`, refs: [] });
  }

  // ---------- Lifting: progression & stalls ----------
  const byEx: Record<string, { date: string; best: number; belowMin: boolean }[]> = {};
  for (const s of sessions.filter((s) => daysAgo(s.date, now) <= 56))
    for (const e of s.entries) {
      const done = e.sets.filter((x) => x.done);
      if (!done.length) continue;
      (byEx[e.exerciseId] ??= []).push({
        date: s.date,
        best: Math.max(...done.map((x) => score(x.weight, x.reps))),
        belowMin: done.filter((x) => x.reps < e.repMin).length >= Math.ceil(done.length / 2),
      });
    }
  const progressing: string[] = [];
  const stalled: string[] = [];
  const tooHeavy: string[] = [];
  for (const [id, hist] of Object.entries(byEx)) {
    const name = EXERCISE_BY_ID[id]?.name ?? id;
    if (hist.length >= 2 && hist[hist.length - 1].belowMin && hist[hist.length - 2].belowMin) tooHeavy.push(name);
    if (hist.length < 3) continue;
    const last3 = hist.slice(-3);
    const before = hist.slice(0, -3);
    const peakBefore = Math.max(...(before.length ? before : [last3[0]]).map((h) => h.best));
    const peakRecent = Math.max(...last3.map((h) => h.best));
    if (before.length && peakRecent <= peakBefore * 1.005) stalled.push(name);
    else if (last3[2].best > last3[0].best) progressing.push(name);
  }
  if (progressing.length) out.push({ id: 'progressing', level: 'good', area: 'lifting', title: `Getting stronger on ${progressing.length} exercise${progressing.length > 1 ? 's' : ''}`, detail: progressing.join(', ') + '.', refs: ['plotkin2022progression'] });
  if (stalled.length) out.push({ id: 'stalled', level: 'warn', area: 'lifting', title: `Stalled: ${list(stalled)}`, detail: (stalled.length > 3 ? `All stalled: ${stalled.join(', ')}. ` : '') + 'No improvement in estimated strength over your last 3 sessions. Options, in order: check sleep and food first, then drop the load ~10% and build back up, or swap to an alternative for the same muscle.', refs: ['plotkin2022progression', 'dattilo2011sleep'] });
  if (tooHeavy.length) out.push({ id: 'tooheavy', level: 'info', area: 'lifting', title: `Load may be too heavy: ${list(tooHeavy)}`, detail: 'Most sets fell below the bottom of the rep range two sessions in a row. Drop the weight slightly so you land inside the range with 1–3 reps in reserve.', refs: ['refalo2023failure'] });

  // ---------- Lifting: weekly volume ----------
  if (sessions.length >= 2) {
    const vol = weeklySetsPerMuscle(sessions, now);
    const focus = state.focusMuscles ?? [];
    const watched = vol.filter((v) => MUSCLE_BY_ID[v.id].major || focus.includes(v.id));
    const low = watched.filter((v) => v.sets < muscleTarget(state, v.id));
    const lowFocus = low.filter((v) => focus.includes(v.id));
    const high = vol.filter((v) => v.sets > ZONES.high);
    const table = vol.map((v) => `${v.muscle} ${v.sets}`).join(' · ');
    if (lowFocus.length)
      out.push({ id: 'volume-focus', level: 'warn', area: 'lifting', title: `Focus muscles under target: ${list(lowFocus.map((l) => `${l.muscle} ${l.sets}/${muscleTarget(state, l.id)}`))}`, detail: `You've chosen to prioritise these, so the target is ${muscleTarget(state, lowFocus[0].id)} hard sets a week. Add 1–2 sets to an exercise that trains them, or add one more exercise for them at the end of a session.`, refs: ['schoenfeld2017volume', 'bazvalle2022volume'] });
    if (goal === 'gain' && low.length > lowFocus.length)
      out.push({ id: 'volume-low', level: 'info', area: 'lifting', title: low.length === watched.length ? 'All major muscles under 10 weekly sets' : `Under 10 weekly sets: ${list(low.filter((l) => !focus.includes(l.id)).map((l) => l.muscle))}`, detail: `Average hard sets per week (last 4 weeks): ${table}. Growth keeps improving up to ~10–20 sets per muscle per week. With limited time, pick up to 3 focus muscles in Me and prioritise those rather than trying to raise everything.`, refs: ['schoenfeld2017volume', 'bazvalle2022volume', 'schoenfeld2016frequency'] });
    else if (high.length)
      out.push({ id: 'volume-high', level: 'info', area: 'lifting', title: `High volume: ${high.map((l) => l.muscle).join(', ')}`, detail: `${table}. Over ~20 sets/week is fine if you're recovering, but watch for stalls and nagging joints.`, refs: ['bazvalle2022volume'] });
    else if (!low.length) out.push({ id: 'volume-ok', level: 'good', area: 'lifting', title: 'Weekly volume is in a productive range', detail: table, refs: ['schoenfeld2017volume'] });
  }

  // ---------- Running ----------
  const recentRuns = runs.filter((r) => daysAgo(r.date, now) <= 28);
  const hasHistory = runs.some((r) => daysAgo(r.date, now) >= 21);
  if (recentRuns.length >= 3) {
    const easy = recentRuns.filter((r) => !isHardRun(r)).length / recentRuns.length;
    if (easy < 0.7) out.push({ id: 'intensity', level: 'warn', area: 'running', title: `Only ${Math.round(easy * 100)}% of runs were easy`, detail: 'Aim for roughly 80% easy (conversational pace, RPE 3–4) and ~20% hard. Too many hard runs raises fatigue and also cuts into lifting recovery.', refs: ['seiler2010tid', 'wilson2012concurrent'] });
    else out.push({ id: 'intensity', level: 'good', area: 'running', title: `${Math.round(easy * 100)}% of runs easy`, detail: 'Your intensity balance matches the ~80/20 pattern that endurance research supports.', refs: ['seiler2010tid'] });
  }
  if (hasHistory) {
    const { acute, chronic, ratio } = runLoad(runs, now);
    if (ratio !== undefined && chronic >= 5 && ratio > 1.5)
      out.push({ id: 'spike', level: 'warn', area: 'running', title: `Running spike: ${acute.toFixed(1)} km this week vs ${chronic.toFixed(1)} km average`, detail: 'This week is well above your recent 4-week average. Sharp jumps are linked with higher injury risk. Build gradually instead.', refs: ['gabbett2016paradox'] });
    else if (ratio !== undefined && chronic >= 5 && ratio > 1.3)
      out.push({ id: 'spike', level: 'info', area: 'running', title: 'Running load climbing quickly', detail: `${acute.toFixed(1)} km in the last 7 days vs a ${chronic.toFixed(1)} km weekly average. Fine for one week, but don't stack several of these.`, refs: ['gabbett2016paradox'] });
  }
  if (state.coach.weeklyKm) {
    const { acute } = runLoad(runs, now);
    out.push({ id: 'run-target', level: acute >= state.coach.weeklyKm * 0.9 ? 'good' : 'info', area: 'running', title: `Weekly target: ${acute.toFixed(1)} / ${state.coach.weeklyKm} km`, detail: state.coach.runNotes ?? 'Target set at your last coach check-in.', refs: [] });
  }
  // Easy pace trend
  const easyPace = (from: number, to: number) => {
    const rs = runs.filter((r) => !isHardRun(r) && daysAgo(r.date, now) >= from && daysAgo(r.date, now) < to);
    const km = rs.reduce((a, r) => a + r.distanceKm, 0);
    return km >= 5 ? rs.reduce((a, r) => a + r.durationSec, 0) / km : undefined;
  };
  const p1 = easyPace(0, 28), p0 = easyPace(28, 56);
  if (p1 && p0 && p0 - p1 > 5)
    out.push({ id: 'pace', level: 'good', area: 'running', title: `Easy pace ${Math.round(p0 - p1)} s/km faster than last month`, detail: 'Getting faster at the same easy effort is a solid sign your aerobic fitness is improving.', refs: [] });

  // ---------- Concurrent interference ----------
  let clashes = 0;
  for (const s of sessions.filter((s) => daysAgo(s.date, now) <= 28)) {
    const legs = s.entries.some((e) => ['squat', 'hinge'].includes(EXERCISE_BY_ID[e.exerciseId]?.pattern ?? ''));
    if (!legs) continue;
    const t = new Date(s.date).getTime();
    if (runs.some((r) => isHardRun(r) && t - new Date(r.date).getTime() > 0 && t - new Date(r.date).getTime() < 30 * 3600000)) clashes++;
  }
  if (clashes) out.push({ id: 'interference', level: 'info', area: 'recovery', title: `${clashes} leg session${clashes > 1 ? 's' : ''} right after a hard run`, detail: 'Hard runs within ~24 hours before squats or deadlifts can blunt the lifting session. Keep the run before a leg day easy, or put hard runs after lifting days.', refs: ['wilson2012concurrent', 'petre2021concurrent'] });

  // ---------- Body ----------
  const trend = weightTrend(state, now);
  if (trend) {
    const pct = trend.perWeekPct;
    const s = `${trend.perWeekKg >= 0 ? '+' : ''}${trend.perWeekKg.toFixed(2)} kg/week (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
    if (goal === 'gain') {
      if (pct > 0.6) out.push({ id: 'weight', level: 'warn', area: 'body', title: `Weight rising fast: ${s}`, detail: 'Above ~0.5%/week usually means more fat gain than needed. Trim intake slightly.', refs: ['iraki2019offseason'] });
      else if (pct < 0.1) out.push({ id: 'weight', level: 'info', area: 'body', title: `Weight flat: ${s}`, detail: 'For building muscle, a slow gain of ~0.25–0.5%/week helps. If strength is also stalling, add a small snack or ~200 kcal/day. If you mainly want to stay lean while running, flat is fine.', refs: ['iraki2019offseason'] });
      else out.push({ id: 'weight', level: 'good', area: 'body', title: `Weight trend on target: ${s}`, detail: 'Within the ~0.25–0.5%/week lean-gain range.', refs: ['iraki2019offseason'] });
    } else if (goal === 'lose') {
      if (pct < -1.1) out.push({ id: 'weight', level: 'warn', area: 'body', title: `Losing fast: ${s}`, detail: 'Faster than ~1%/week risks losing muscle and hurting training. Eat a little more.', refs: ['helms2014contestprep'] });
      else if (pct > -0.3) out.push({ id: 'weight', level: 'info', area: 'body', title: `Weight not dropping much: ${s}`, detail: 'Aim for ~0.5–1%/week.', refs: ['helms2014contestprep'] });
      else out.push({ id: 'weight', level: 'good', area: 'body', title: `Fat-loss rate on target: ${s}`, detail: 'Within ~0.5–1%/week.', refs: ['helms2014contestprep'] });
    } else out.push({ id: 'weight', level: Math.abs(pct) < 0.3 ? 'good' : 'info', area: 'body', title: `Weight trend: ${s}`, detail: 'Your goal reads as maintenance. Small fluctuations are normal.', refs: [] });
  }
  const bw = trend?.latest ?? state.profile.weightKg;
  if (bw) out.push({ id: 'protein', level: 'info', area: 'body', title: `Protein: ~${Math.round(bw * 1.6)}–${Math.round(bw * 2.2)} g/day`, detail: `1.6–2.2 g per kg at ${bw} kg, spread over 3–5 meals.`, refs: ['morton2018protein'] });

  // ---------- Recovery ----------
  const lastCi = state.checkIns[state.checkIns.length - 1];
  if (lastCi && daysAgo(lastCi.date, now) <= 10 && ((lastCi.sleep ?? 3) <= 2 || (lastCi.stress ?? 3) >= 4))
    out.push({ id: 'recovery', level: 'warn', area: 'recovery', title: 'Low sleep / high stress at your last check-in', detail: 'During rough patches, hold your loads steady instead of pushing for PRs. Keep runs easy. Showing up still counts.', refs: ['dattilo2011sleep'] });
  if (lastCi && (lastCi.soreness ?? 0) >= 4)
    out.push({ id: 'soreness', level: 'warn', area: 'recovery', title: 'High soreness or niggles reported', detail: 'Swap any exercise that hurts to a comfortable alternative (⇄ in the workout). Persistent pain is worth getting assessed.', refs: [] });

  // ---------- Check-in & programme review ----------
  const due = state.coach.nextCheckIn ? new Date(state.coach.nextCheckIn).getTime() <= now : !lastCi || daysAgo(lastCi.date, now) >= 14;
  if (due) out.push({ id: 'checkin-due', level: 'info', area: 'consistency', title: 'Check-in due', detail: 'Log weight, how you feel, and optionally photos, then send the coach pack to Claude.', refs: [] });
  const firstSession = sessions[0];
  const start = state.programStart ?? firstSession?.date;
  if (start && daysAgo(start, now) >= 70)
    out.push({ id: 'program-age', level: 'info', area: 'lifting', title: `Programme running ${Math.floor(daysAgo(start, now) / 7)} weeks`, detail: 'Programmes are usually run for 8–12 weeks before a review. Ask Claude at your next check-in whether to adjust exercises, volume or rep ranges.', refs: [] });

  const rank: Record<Level, number> = { warn: 0, info: 1, good: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
