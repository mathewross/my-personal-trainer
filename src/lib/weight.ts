import type { AppState } from '../types';
import { dayKey, startOfWeek } from './stats';

export interface WeightPoint { date: string; kg: number }

const DAY = 86400000;

/** Daily weigh-ins plus check-in weights, one value per day (a daily weigh-in wins over a check-in). */
export function allWeights(state: AppState): WeightPoint[] {
  const byDay = new Map<string, WeightPoint>();
  for (const c of state.checkIns) if (c.weightKg) byDay.set(dayKey(c.date), { date: c.date, kg: c.weightKg });
  for (const w of state.weighIns ?? []) byDay.set(dayKey(w.date), w);
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Trailing 7-day average at each weigh-in (averages whatever readings fall in that window). */
export function rollingAverage(points: WeightPoint[], days = 7) {
  return points.map((p) => {
    const t = new Date(p.date).getTime();
    const win = points.filter((q) => { const u = new Date(q.date).getTime(); return u <= t && u > t - days * DAY; });
    return { date: p.date, kg: win.reduce((a, q) => a + q.kg, 0) / win.length, n: win.length };
  });
}

export interface WeekAvg { start: Date; avg: number; n: number; change?: number }

/** Monday-to-Sunday averages, newest last, with the change from the previous week that has data. */
export function weeklyAverages(points: WeightPoint[]): WeekAvg[] {
  const m = new Map<number, number[]>();
  for (const p of points) {
    const k = startOfWeek(new Date(p.date)).getTime();
    (m.get(k) ?? m.set(k, []).get(k)!).push(p.kg);
  }
  const weeks = [...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => ({ start: new Date(k), avg: v.reduce((a, x) => a + x, 0) / v.length, n: v.length } as WeekAvg));
  weeks.forEach((w, i) => { if (i) w.change = w.avg - weeks[i - 1].avg; });
  return weeks;
}

export const todaysWeight = (state: AppState) => (state.weighIns ?? []).find((w) => dayKey(w.date) === dayKey(new Date()));
