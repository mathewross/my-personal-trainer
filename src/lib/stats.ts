import { blocks } from './superset';
import type { AppState, LoggedExercise, Run, Session } from '../types';
import { MUSCLES, ZONES, musclesFor, type MuscleId } from '../data/muscles';
import { e1rm } from './coach';

export const DAY = 86400000;

export function startOfWeek(d: Date | number = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
export const startOfDay = (d: Date | number) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const dayKey = (d: Date | string | number) => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; };

const doneSets = (e: LoggedExercise) => e.sets.filter((s) => s.done);
export const entryVolume = (e: LoggedExercise) => doneSets(e).reduce((a, s) => a + s.weight * s.reps, 0);
export const finished = (s: AppState) => s.sessions.filter((x) => x.finished);

/* ---------------- Exercise history & PRs ---------------- */

export interface ExercisePoint {
  sessionId: string;
  date: string;
  bestE1rm: number;
  topWeight: number;
  topReps: number;
  volume: number;
  sets: { weight: number; reps: number }[];
  /** Which records this session set (compared with everything before it). */
  prs: PrKind[];
}
export type PrKind = 'e1rm' | 'weight' | 'volume';
export const PR_LABEL: Record<PrKind, string> = { e1rm: 'Est. 1RM', weight: 'Heaviest weight', volume: 'Session volume' };

export const score = (w: number, r: number) => (w > 0 ? e1rm(w, r) : r);

export function exerciseHistory(sessions: Session[], exerciseId: string): ExercisePoint[] {
  const out: ExercisePoint[] = [];
  let maxE = 0, maxW = 0, maxV = 0;
  for (const s of sessions) {
    if (!s.finished) continue;
    const entries = s.entries.filter((e) => e.exerciseId === exerciseId);
    const sets = entries.flatMap(doneSets);
    if (!sets.length) continue;
    // Bodyweight sets (0 kg) are scored by reps so progress still shows up.
    const bestE1rm = Math.max(...sets.map((x) => score(x.weight, x.reps)));
    const top = sets.reduce((a, x) => (x.weight > a.weight || (x.weight === a.weight && x.reps > a.reps) ? x : a), sets[0]);
    const volume = sets.reduce((a, x) => a + x.weight * x.reps, 0);
    const prs: PrKind[] = [];
    if (out.length) {
      if (bestE1rm > maxE + 0.01) prs.push('e1rm');
      if (top.weight > maxW) prs.push('weight');
      if (volume > maxV) prs.push('volume');
    }
    maxE = Math.max(maxE, bestE1rm); maxW = Math.max(maxW, top.weight); maxV = Math.max(maxV, volume);
    out.push({ sessionId: s.id, date: s.date, bestE1rm, topWeight: top.weight, topReps: top.reps, volume, sets: sets.map(({ weight, reps }) => ({ weight, reps })), prs });
  }
  return out;
}

export function performedExercises(sessions: Session[]) {
  const last: Record<string, string> = {};
  for (const s of sessions) if (s.finished) for (const e of s.entries) if (e.sets.some((x) => x.done)) last[e.exerciseId] = s.date;
  return Object.entries(last).sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => id);
}

/** Every PR set across all exercises, with dates (first session of an exercise is a baseline, not a PR). */
export function allPrs(sessions: Session[]) {
  const out: { exerciseId: string; date: string; kinds: PrKind[]; point: ExercisePoint }[] = [];
  for (const id of performedExercises(sessions))
    for (const p of exerciseHistory(sessions, id)) if (p.prs.length) out.push({ exerciseId: id, date: p.date, kinds: p.prs, point: p });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Previous best e1RM and weight for an exercise, from sessions other than `excludeId`. */
export function bests(sessions: Session[], exerciseId: string, excludeId?: string) {
  let e = 0, w = 0;
  for (const s of sessions) {
    if (!s.finished || s.id === excludeId) continue;
    for (const en of s.entries) if (en.exerciseId === exerciseId) for (const x of doneSets(en)) { e = Math.max(e, score(x.weight, x.reps)); w = Math.max(w, x.weight); }
  }
  return { e1rm: e, weight: w };
}

/* ---------------- Muscle volume ---------------- */

export function setsPerMuscle(sessions: Session[], from: number, to: number) {
  const totals = Object.fromEntries(MUSCLES.map((m) => [m.id, 0])) as Record<MuscleId, number>;
  for (const s of sessions) {
    if (!s.finished) continue;
    const t = new Date(s.date).getTime();
    if (t < from || t >= to) continue;
    for (const e of s.entries) {
      const n = doneSets(e).length;
      for (const [m, w] of Object.entries(musclesFor(e.exerciseId))) totals[m as MuscleId] += n * (w ?? 0);
    }
  }
  return totals;
}

/** Average weekly sets per muscle over the last `weeks` weeks (or since the first workout, if sooner). */
export function weeklyMuscleSets(sessions: Session[], now = Date.now(), weeks = 4) {
  const first = sessions.find((s) => s.finished);
  const span = first ? Math.min(weeks, Math.max(1, Math.ceil((now - new Date(first.date).getTime()) / (7 * DAY)))) : weeks;
  const totals = setsPerMuscle(sessions, now - weeks * 7 * DAY, now + DAY);
  return Object.fromEntries(MUSCLES.map((m) => [m.id, Math.round((totals[m.id] / span) * 10) / 10])) as Record<MuscleId, number>;
}

export function muscleTarget(state: AppState, m: MuscleId) {
  return state.focusMuscles?.includes(m) ? 14 : ZONES.growth;
}

/* ---------------- Calendars & weekly series ---------------- */

export interface DayActivity { date: Date; lifts: Session[]; runs: Run[] }

export function activityDays(state: AppState, weeks: number, now = new Date()): DayActivity[] {
  const start = startOfWeek(now);
  start.setDate(start.getDate() - 7 * (weeks - 1));
  const byDay: Record<string, DayActivity> = {};
  const days: DayActivity[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const a = { date: d, lifts: [], runs: [] };
    byDay[dayKey(d)] = a;
    days.push(a);
  }
  for (const s of finished(state)) byDay[dayKey(s.date)]?.lifts.push(s);
  for (const r of state.runs) byDay[dayKey(r.date)]?.runs.push(r);
  return days;
}

export function weeklySeries<T>(items: T[], dateOf: (t: T) => string, value: (t: T) => number, weeks: number, now = new Date()) {
  const start = startOfWeek(now);
  start.setDate(start.getDate() - 7 * (weeks - 1));
  const out = Array.from({ length: weeks }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + 7 * i);
    return { start: d, value: 0, count: 0 };
  });
  for (const it of items) {
    const i = Math.floor((new Date(dateOf(it)).getTime() - start.getTime()) / (7 * DAY));
    if (i >= 0 && i < weeks) { out[i].value += value(it); out[i].count++; }
  }
  return out;
}

/** Consecutive weeks (ending with the current or last week) with at least `min` sessions of any kind. */
export function weekStreak(state: AppState, min = 2, now = new Date()) {
  const weeks = weeklySeries<{ date: string }>([...finished(state), ...state.runs], (x) => x.date, () => 1, 104, now);
  let i = weeks.length - 1;
  if (weeks[i].count < min) i--; // current week may still be in progress
  let n = 0;
  for (; i >= 0 && weeks[i].count >= min; i--) n++;
  return n;
}

/* ---------------- Runs ---------------- */

export const pace = (r: Run) => (r.distanceKm ? r.durationSec / r.distanceKm : Infinity);

export function runRecords(runs: Run[]) {
  const longest = runs.reduce<Run | undefined>((a, r) => (!a || r.distanceKm > a.distanceKm ? r : a), undefined);
  const fastestOver = (km: number) => runs.filter((r) => r.distanceKm >= km).reduce<Run | undefined>((a, r) => (!a || pace(r) < pace(a) ? r : a), undefined);
  return { longest, fastest5: fastestOver(5), fastest10: fastestOver(10), fastestHalf: fastestOver(21.1) };
}

export function monthlyTotals(runs: Run[]) {
  const m: Record<string, { key: string; date: Date; km: number; count: number; sec: number }> = {};
  for (const r of runs) {
    const d = new Date(r.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    (m[key] ??= { key, date: new Date(d.getFullYear(), d.getMonth(), 1), km: 0, count: 0, sec: 0 });
    m[key].km += r.distanceKm; m[key].count++; m[key].sec += r.durationSec;
  }
  return m;
}

/* ---------------- Templates ---------------- */

/** Rough session length: ~45 s per working set + the rest after it, ~1.5 min setup per exercise, 5 min warm-up. */
export function estimateMinutes(items: { sets: number; restSec: number; superset?: string }[]) {
  // A superset rests once per round (the longest rest in the group) instead of after every set.
  const sec = blocks(items).reduce((a, b) => {
    const its = b.idx.map((i) => items[i]);
    const rounds = Math.max(...its.map((it) => it.sets));
    const rest = Math.max(...its.map((it) => it.restSec));
    const work = its.reduce((w, it) => w + it.sets * 45 + 90 + 60, 0) + (its.length > 1 ? its.length * 15 * rounds : 0);
    return a + work + Math.max(0, rounds - 1) * rest;
  }, 0) + 300;
  return Math.round(sec / 60 / 5) * 5;
}

export const fmtRest = (sec: number) => (sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
