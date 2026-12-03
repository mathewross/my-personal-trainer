import { useSyncExternalStore } from 'react';
import type { AppState } from './types';
import { SEED_TEMPLATES } from './data/program';
import { EQUIPMENT } from './data/exercises';

const KEY = 'mpt-state-v1';

const initial = (): AppState => ({
  version: 1,
  profile: { name: '', goals: 'Build and maintain muscle (upper body, shoulders, arms) while running regularly.' },
  // Default: Mon, Wed, Thu-ish pattern — user edits this in Me tab.
  availability: { days: [true, false, true, false, true, false, false], minutes: 60 },
  // Assume a typical commercial gym until the user edits it.
  equipment: EQUIPMENT.map((e) => e.id),
  templates: SEED_TEMPLATES,
  nextTemplate: 0,
  sessions: [],
  runs: [],
  checkIns: [],
  weighIns: [],
  coachLog: [],
  coach: {},
  onboarded: false,
});

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...initial(), onboarded: true, ...JSON.parse(raw) };
  } catch {
    /* fall through */
  }
  return initial();
}

let state: AppState = load();
const listeners = new Set<() => void>();

export function getState() {
  return state;
}

export function setState(update: (s: AppState) => AppState) {
  state = update(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked — keep in memory */
  }
  listeners.forEach((l) => l());
}

export function replaceState(next: AppState) {
  setState(() => ({ ...initial(), ...next }));
}

export function resetState() {
  setState(() => initial());
}

export function useStore<T>(select: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => select(state)
  );
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Record a weigh-in, replacing any earlier one on the same day. */
export function logWeight(kg: number, date = new Date()) {
  const key = (d: string | Date) => new Date(d).toDateString();
  setState((s) => ({
    ...s,
    weighIns: [...(s.weighIns ?? []).filter((w) => key(w.date) !== key(date)), { date: date.toISOString(), kg }].sort((a, b) => a.date.localeCompare(b.date)),
    profile: { ...s.profile, weightKg: kg },
  }));
}
