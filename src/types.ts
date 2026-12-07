import type { EquipmentId } from './data/exercises';
import type { MuscleId } from './data/muscles';

export interface TemplateItem {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  restSec: number;
  /** Items sharing this id are done as a superset (kept next to each other). */
  superset?: string;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  focus: string;
  items: TemplateItem[];
}

export interface LoggedSet {
  weight: number;
  reps: number;
  done: boolean;
}

export interface LoggedExercise {
  /** Exercise actually performed (may be a swap). */
  exerciseId: string;
  /** Exercise in the template slot. */
  plannedId: string;
  repMin: number;
  repMax: number;
  restSec: number;
  sets: LoggedSet[];
  /** Exercises sharing this id are a superset: done back to back, resting after each round. Members sit next to each other. */
  superset?: string;
}

export interface Session {
  id: string;
  date: string; // ISO
  templateId: string;
  templateName: string;
  entries: LoggedExercise[];
  notes?: string;
  finished: boolean;
  /** Logged after the fact (no live timers). */
  backdated?: boolean;
  /** ISO time the workout was finished. */
  endedAt?: string;
}

export type RunType = 'easy' | 'long' | 'tempo' | 'intervals' | 'race';

export interface Run {
  id: string;
  date: string; // ISO
  distanceKm: number;
  durationSec: number;
  type: RunType;
  effort?: number; // RPE 1–10
  notes?: string;
  avgHr?: number;
  source: RunSource;
  /** Start time, for de-duplicating imports. */
  externalKey?: string;
}

export type RunSource = 'manual' | 'strava' | 'garmin' | 'file' | 'intervals';

export interface CheckIn {
  id: string;
  date: string; // ISO
  weightKg?: number;
  waistCm?: number;
  /** 1–5 scales */
  sleep?: number;
  energy?: number;
  stress?: number;
  soreness?: number;
  notes?: string;
  /** IDs of photos in IndexedDB, keyed by pose. */
  photos: { pose: 'front' | 'side' | 'back'; id: string }[];
}

export interface CoachLogEntry {
  id: string;
  date: string;
  summary: string;
  notesForNext?: string;
  changes: string[];
  raw?: string;
}

export interface CoachTargets {
  weeklyKm?: number;
  runNotes?: string;
  focus?: string[];
  nextCheckIn?: string; // ISO date
}

export interface Profile {
  name: string;
  heightCm?: number;
  weightKg?: number;
  goals: string;
}

export interface Availability {
  /** Monday-first: index 0 = Monday. */
  days: boolean[];
  minutes: number;
}

export interface AppState {
  version: 1;
  profile: Profile;
  availability: Availability;
  equipment: EquipmentId[];
  templates: WorkoutTemplate[];
  /** Index into templates for the next lifting session. */
  nextTemplate: number;
  sessions: Session[];
  runs: Run[];
  checkIns: CheckIn[];
  coachLog: CoachLogEntry[];
  coach: CoachTargets;
  /** ISO date the current programme started (for "time to review" prompts). */
  programStart?: string;
  onboarded?: boolean;
  activeSessionId?: string;
  /** Up to 3 muscles to prioritise (raises their weekly set target). */
  focusMuscles?: MuscleId[];
  /** Daily weigh-ins, one per day. */
  weighIns?: { date: string; kg: number }[];
  theme?: 'dark' | 'light' | 'auto';
  /** Intervals.icu sync settings (key is stored only on this device). */
  intervals?: { apiKey: string; athleteId?: string; lastSync?: string; lastResult?: string };
}
