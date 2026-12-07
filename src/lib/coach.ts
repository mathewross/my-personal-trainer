import type { AppState, LoggedExercise, Session, TemplateItem } from '../types';
import { EXERCISE_BY_ID, alternativesFor, isAvailable } from '../data/exercises';

export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Most recent finished entry for an exercise, with the session it came from. */
export function lastPerformance(sessions: Session[], exerciseId: string) {
  for (let i = sessions.length - 1; i >= 0; i--) {
    const s = sessions[i];
    if (!s.finished) continue;
    const e = s.entries.find((x) => x.exerciseId === exerciseId && x.sets.some((st) => st.done));
    if (e) return { session: s, entry: e };
  }
  return undefined;
}

export interface Target {
  weight: number;
  reps: number;
  message: string;
  kind: 'start' | 'increase' | 'build';
}

/**
 * Double progression: build reps at a fixed weight until every set hits the top
 * of the range, then add the smallest practical increment and drop back to the bottom.
 */
export function progressionTarget(
  sessions: Session[],
  exerciseId: string,
  repMin: number,
  repMax: number
): Target {
  const last = lastPerformance(sessions, exerciseId);
  if (!last) {
    return {
      weight: 0,
      reps: repMin,
      kind: 'start',
      message: `First time: pick a load you can do for ${repMin} clean reps with 1–3 in reserve.`,
    };
  }
  const done = last.entry.sets.filter((s) => s.done);
  const weight = Math.max(...done.map((s) => s.weight));
  const topSets = done.filter((s) => s.weight === weight);
  const allTop = topSets.length >= last.entry.sets.length && topSets.every((s) => s.reps >= repMax);
  const inc = EXERCISE_BY_ID[exerciseId]?.increment ?? 2.5;
  if (allTop && inc > 0) {
    return {
      weight: weight + inc,
      reps: repMin,
      kind: 'increase',
      message: `You hit ${repMax} on every set last time — go up to ${weight + inc} kg and build back from ${repMin}.`,
    };
  }
  const lastReps = topSets.map((s) => s.reps).join(', ');
  return {
    weight,
    reps: Math.min(repMax, Math.max(repMin, Math.min(...topSets.map((s) => s.reps)) + 1)),
    kind: 'build',
    message: `Last time: ${weight} kg × ${lastReps}. Add a rep where you can.`,
  };
}

/** Build a fresh logged exercise for a template slot, swapping if equipment is missing. */
export function prepareEntry(state: AppState, item: TemplateItem): LoggedExercise {
  let exerciseId = item.exerciseId;
  const ex = EXERCISE_BY_ID[exerciseId];
  if (ex && !isAvailable(ex, state.equipment)) {
    const alt = alternativesFor(exerciseId, state.equipment).find((a) =>
      isAvailable(a, state.equipment)
    );
    if (alt) exerciseId = alt.id;
  }
  return { ...buildEntry(state.sessions, exerciseId, item.exerciseId, item), superset: item.superset };
}

export function buildEntry(
  sessions: Session[],
  exerciseId: string,
  plannedId: string,
  item: Pick<TemplateItem, 'sets' | 'repMin' | 'repMax' | 'restSec'>
): LoggedExercise {
  const t = progressionTarget(sessions, exerciseId, item.repMin, item.repMax);
  return {
    exerciseId,
    plannedId,
    repMin: item.repMin,
    repMax: item.repMax,
    restSec: item.restSec,
    sets: Array.from({ length: item.sets }, () => ({ weight: t.weight, reps: t.reps, done: false })),
  };
}

export type PlanSlot = { day: number; kind: 'lift' | 'run' | 'rest'; label: string };

/**
 * Spread lifting across available days with as much gap as possible; the rest of the
 * available days become runs. Two lifts/week is the default (matches the A/B programme);
 * with 5+ available days a third lift is added.
 */
export function weeklyPlan(state: AppState): PlanSlot[] {
  const avail = state.availability.days.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
  const n = avail.length;
  const lifts = n === 0 ? 0 : n <= 2 ? n : n >= 5 ? 3 : 2;
  const liftDays = new Set<number>(pickLiftDays(avail, lifts));

  const templates = state.templates;
  let t = state.nextTemplate;
  let runCount = 0;
  const today = todayIndex();
  return DAY_SHORT.map((_, day) => {
    if (liftDays.has(day)) {
      // Only label upcoming days; past days in the week are already done or missed.
      if (day < today) return { day, kind: 'lift', label: 'Lift' };
      const tpl = templates[t % templates.length];
      t++;
      return { day, kind: 'lift', label: tpl ? tpl.name : 'Lift' };
    }
    if (avail.includes(day)) {
      runCount++;
      return { day, kind: 'run', label: runCount === 1 ? 'Easy / long run' : 'Run' };
    }
    return { day, kind: 'rest', label: 'Rest' };
  });
}

/**
 * Choose lift days that are as far apart as possible across the week (including the wrap from
 * Sunday to Monday), so runs fall between lifts rather than lifts landing back to back.
 * Ties go to the most even spacing, then the earliest days.
 */
export function pickLiftDays(avail: number[], lifts: number): number[] {
  if (lifts <= 0) return [];
  if (lifts >= avail.length) return [...avail];
  let best: number[] = [];
  let bestKey: number[] = [];
  const combos = (start: number, chosen: number[]) => {
    if (chosen.length === lifts) {
      const gaps = chosen.map((d, i) => (i + 1 < chosen.length ? chosen[i + 1] - d : chosen[0] + 7 - d));
      const key = [-Math.min(...gaps), gaps.reduce((a, g) => a + g * g, 0), ...chosen];
      const i = key.findIndex((v, j) => v !== bestKey[j]);
      if (!best.length || (i >= 0 && key[i] < bestKey[i])) {
        best = chosen; bestKey = key;
      }
      return;
    }
    for (let i = start; i < avail.length; i++) combos(i + 1, [...chosen, avail[i]]);
  };
  combos(0, []);
  return best;
}

export const todayIndex = () => (new Date().getDay() + 6) % 7;

export function sessionVolume(s: Session) {
  return s.entries.reduce(
    (sum, e) => sum + e.sets.filter((x) => x.done).reduce((a, x) => a + x.weight * x.reps, 0),
    0
  );
}

/** Epley estimated 1RM. */
export const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30));

export function formatPace(km: number, sec: number) {
  if (!km) return '–';
  const p = sec / km;
  return `${Math.floor(p / 60)}:${String(Math.round(p % 60)).padStart(2, '0')}/km`;
}

export function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
