import type { AppState, TemplateItem } from '../types';
import { EQUIPMENT, EXERCISES, EXERCISE_BY_ID, PATTERN_LABEL } from '../data/exercises';
import { analyze, runLoad, weeklySetsPerMuscle, weightTrend } from './insights';
import { allWeights, weeklyAverages } from './weight';
import { DAY_SHORT, e1rm, formatDuration, formatPace, weeklyPlan } from './coach';
import { uid } from '../store';

const DAY = 86400000;
const d = (iso: string) => iso.slice(0, 10);

export const RESPONSE_FORMAT = `## How to reply
Write your coaching feedback for me in plain language first (what's going well, what to change, why, citing research ids where relevant).

Then end with ONE fenced code block tagged \`json\` that the app will import. Use only exercise ids and workout ids listed in this pack. Omit anything you don't want to change. Schema:

\`\`\`json
{
  "summary": "2–3 sentence summary of this check-in",
  "notes_for_next_time": "what you want to look at next check-in (the app stores this and sends it back to you)",
  "plan_changes": [
    { "type": "update_exercise", "workout": "A", "exercise": "bench", "sets": 3, "repMin": 6, "repMax": 10, "restSec": 150 },
    { "type": "replace_exercise", "workout": "A", "exercise": "bench", "with": "db_bench" },
    { "type": "add_exercise", "workout": "B", "exercise": "hammer_curl", "sets": 2, "repMin": 10, "repMax": 15, "restSec": 75 },
    { "type": "remove_exercise", "workout": "B", "exercise": "leg_curl" }
  ],
  "run_targets": { "weekly_km": 15, "notes": "e.g. 2 easy runs + 1 long, all conversational" },
  "focus": ["short bullet the app shows on the home screen", "..."],
  "next_checkin_days": 14
}
\`\`\``;

export function projectInstructions() {
  return `You are my personal strength and running coach. I use an app called "My Personal Trainer" that logs my lifting and runs on my phone.

How we work:
- Each check-in I'll share a "coach pack" (markdown, sometimes with progress photos). It contains my profile, goals, availability, gym equipment, current programme, recent training, runs, check-ins, the app's own rule-based analysis, and your previous coaching notes (the coach log).
- Treat the coach log as your memory. Build on what you said and decided before, and check whether last time's changes worked.
- Base advice on the research library in the project files and cite study ids, e.g. [schoenfeld2017volume]. Say clearly when something is your judgement rather than evidence.
- I'm busy: keep plans realistic for my available days and session length. Prefer small, specific changes over overhauls, unless the programme has run its course (8–12 weeks).
- I train both lifting and running. Manage the interference: easy runs mostly (≈80/20), hard runs away from leg days.
- Photos: give honest, encouraging, specific observations (changes over time, which areas are developing, posture). Body-fat estimates from photos are rough, so give a range and say so. Lighting and pose differences can mislead.
- Safety first: if I mention pain or injury, recommend modifying or swapping, and suggest getting it assessed if it persists.
- Always finish with the JSON block described in the pack's "How to reply" section so the app can import your changes.`;
}

export function buildCoachPack(state: AppState, opts: { assessment?: boolean; photoNames?: string[] } = {}) {
  const now = Date.now();
  const lines: string[] = [];
  const P = (s = '') => lines.push(s);
  const p = state.profile;
  const ago = (iso: string) => (now - new Date(iso).getTime()) / DAY;

  P(`# Coach pack: ${new Date().toDateString()}${opts.assessment ? ' (INITIAL ASSESSMENT)' : ''}`);
  P();
  if (opts.assessment) {
    P('This is my first check-in. Please assess my current running and lifting baseline from the history below, then set up the plan: confirm or adjust the programme, set weekly running targets, and tell me what to focus on for the next 2–4 weeks.');
    P();
  }
  P('## Me');
  P(`- Name: ${p.name || '—'}; height ${p.heightCm ?? '?'} cm; weight ${p.weightKg ?? '?'} kg`);
  P(`- Goals: ${p.goals || '—'}`);
  P(`- Available days: ${state.availability.days.map((on, i) => (on ? DAY_SHORT[i] : null)).filter(Boolean).join(', ')} · ~${state.availability.minutes} min per session`);
  P(`- Current weekly layout: ${weeklyPlan(state).filter((x) => x.kind !== 'rest').map((x) => `${DAY_SHORT[x.day]} ${x.kind === 'lift' ? 'lift' : 'run'}`).join(', ')}`);
  const missing = EQUIPMENT.filter((e) => !state.equipment.includes(e.id)).map((e) => e.label);
  P(`- Gym equipment missing: ${missing.length ? missing.join(', ') : 'none (full commercial gym)'}`);
  P();

  P('## Coach log (your previous notes, oldest first)');
  if (!state.coachLog.length) P('_No previous check-ins._');
  for (const c of state.coachLog.slice(-8)) {
    P(`### ${d(c.date)}`);
    P(c.summary);
    if (c.changes.length) P('Changes applied: ' + c.changes.join('; '));
    if (c.notesForNext) P('Your note for next time: ' + c.notesForNext);
  }
  if (state.coach.focus?.length) P(`Current focus: ${state.coach.focus.join(' / ')}`);
  if (state.coach.weeklyKm) P(`Current run target: ${state.coach.weeklyKm} km/week. ${state.coach.runNotes ?? ''}`);
  P();

  P('## Current programme (rotates in order; missed sessions are not doubled up)');
  for (const t of state.templates) {
    P(`### Workout ${t.id}: ${t.name} (${t.focus})`);
    for (const it of t.items) P(`- ${it.exerciseId} (${EXERCISE_BY_ID[it.exerciseId]?.name}): ${it.sets} × ${it.repMin}–${it.repMax}, rest ${it.restSec}s`);
  }
  if (state.programStart) P(`Programme started ${d(state.programStart)}.`);
  P();

  P("## App's automatic analysis");
  for (const i of analyze(state, now)) P(`- [${i.level}] ${i.title}: ${i.detail}${i.refs.length ? ` (${i.refs.join(', ')})` : ''}`);
  P();
  P('Weekly hard sets per muscle (4-week avg, fractional credit for synergists): ' + weeklySetsPerMuscle(state.sessions, now).map((v) => `${v.muscle} ${v.sets}`).join(', '));
  if (state.focusMuscles?.length) P(`Focus muscles chosen by me (prioritise these): ${state.focusMuscles.join(', ')}.`);
  P();

  // Lifting history
  const sessions = state.sessions.filter((s) => s.finished);
  const detailDays = opts.assessment ? 84 : 42;
  P(`## Lifting sessions (last ${detailDays / 7} weeks)`);
  const recent = sessions.filter((s) => ago(s.date) <= detailDays);
  if (!recent.length) P('_None logged._');
  for (const s of recent) {
    P(`- ${d(s.date)} ${s.templateName}: ` + s.entries.map((e) => {
      const done = e.sets.filter((x) => x.done);
      const swap = e.exerciseId !== e.plannedId ? `(swapped for ${e.plannedId})` : '';
      return `${e.exerciseId}${swap} ${done.length ? done.map((x) => `${x.weight}×${x.reps}`).join(',') : 'skipped'}`;
    }).join(' | '));
  }
  const older = sessions.filter((s) => ago(s.date) > detailDays);
  if (older.length) {
    P(`Older: ${older.length} sessions since ${d(older[0].date)}. Best estimated 1RMs back then:`);
    const best: Record<string, number> = {};
    for (const s of older) for (const e of s.entries) for (const x of e.sets.filter((x) => x.done)) best[e.exerciseId] = Math.max(best[e.exerciseId] ?? 0, e1rm(x.weight, x.reps));
    P(Object.entries(best).map(([k, v]) => `${k} ${v.toFixed(0)}kg`).join(', '));
  }
  P();

  // Runs
  const runs = state.runs;
  const runDays = opts.assessment ? 56 : 42;
  P(`## Runs (last ${runDays / 7} weeks, detailed)`);
  const rr = runs.filter((r) => ago(r.date) <= runDays);
  if (!rr.length) P('_None logged._');
  for (const r of rr) P(`- ${d(r.date)} ${r.type} ${r.distanceKm} km in ${formatDuration(r.durationSec)} (${formatPace(r.distanceKm, r.durationSec)})${r.avgHr ? `, HR ${r.avgHr}` : ''}${r.effort ? `, RPE ${r.effort}` : ''}${r.notes ? `, "${r.notes}"` : ''}`);
  const months: Record<string, { n: number; km: number; sec: number; long: number }> = {};
  for (const r of runs.filter((r) => ago(r.date) > runDays && ago(r.date) <= 730)) {
    const m = r.date.slice(0, 7);
    const x = (months[m] ??= { n: 0, km: 0, sec: 0, long: 0 });
    x.n++; x.km += r.distanceKm; x.sec += r.durationSec; x.long = Math.max(x.long, r.distanceKm);
  }
  if (Object.keys(months).length) {
    P('Monthly history before that (runs, km, avg pace, longest):');
    for (const [m, x] of Object.entries(months)) P(`- ${m}: ${x.n} runs, ${x.km.toFixed(0)} km, ${formatPace(x.km, x.sec)}, longest ${x.long.toFixed(1)} km`);
  }
  const load = runLoad(runs, now);
  P(`Load: ${load.acute.toFixed(1)} km last 7 days; ${load.chronic.toFixed(1)} km/week 4-week average.`);
  P();

  // Check-ins
  P('## Check-ins');
  const cis = state.checkIns.slice(-6);
  if (!cis.length) P('_None yet._');
  for (const c of cis) P(`- ${d(c.date)}: ${c.weightKg ? c.weightKg + ' kg' : 'no weight'}${c.waistCm ? `, waist ${c.waistCm} cm` : ''}, sleep ${c.sleep}/5, energy ${c.energy}/5, stress ${c.stress}/5, soreness ${c.soreness}/5${c.notes ? `. Notes: "${c.notes}"` : ''}${c.photos.length ? ` [photos: ${c.photos.map((x) => x.pose).join(', ')}]` : ''}`);
  const wt = weightTrend(state, now);
  if (wt) P(`Weight trend (regression over ${wt.readings} weigh-ins, last 8 weeks): ${wt.perWeekKg.toFixed(2)} kg/week (${wt.perWeekPct.toFixed(2)}%/week).`);
  const wk = weeklyAverages(allWeights(state)).slice(-8);
  if (wk.length) P('Weekly average weight (Mon–Sun): ' + wk.map((w) => `w/c ${d(w.start.toISOString())} ${w.avg.toFixed(1)} kg (${w.n} weigh-in${w.n === 1 ? '' : 's'}${w.change !== undefined ? `, ${w.change >= 0 ? '+' : ''}${w.change.toFixed(2)}` : ''})`).join('; '));
  if (opts.photoNames?.length) P(`Attached photos: ${opts.photoNames.join(', ')}. Compare earliest vs latest.`);
  P();

  P('## Exercise library (ids you may use), grouped by movement');
  const groups: Record<string, string[]> = {};
  for (const e of EXERCISES) (groups[PATTERN_LABEL[e.pattern]] ??= []).push(`${e.id}${e.equipment.every((q) => state.equipment.includes(q)) ? '' : ' (not available)'}`);
  for (const [g, ids] of Object.entries(groups)) P(`- ${g}: ${ids.join(', ')}`);
  P(`Workout ids: ${state.templates.map((t) => t.id).join(', ')}`);
  P();
  P(RESPONSE_FORMAT);
  return lines.join('\n');
}

// ---------- Importing Claude's reply ----------

export interface PlanChange {
  type: 'update_exercise' | 'replace_exercise' | 'add_exercise' | 'remove_exercise';
  workout: string;
  exercise: string;
  with?: string;
  sets?: number;
  repMin?: number;
  repMax?: number;
  restSec?: number;
}

export interface CoachReply {
  summary?: string;
  notes_for_next_time?: string;
  plan_changes?: PlanChange[];
  run_targets?: { weekly_km?: number; notes?: string };
  focus?: string[];
  next_checkin_days?: number;
}

export function extractReply(text: string): CoachReply {
  const blocks = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map((m) => m[1]);
  const candidates = blocks.length ? blocks.reverse() : [text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)];
  for (const c of candidates) {
    try {
      const j = JSON.parse(c.trim());
      if (j && typeof j === 'object') return j as CoachReply;
    } catch { /* try next */ }
  }
  throw new Error("Couldn't find the JSON block in that reply. Paste Claude's whole message, including the ```json part.");
}

export interface PreviewItem { change: PlanChange; ok: boolean; text: string }

export function previewChanges(state: AppState, reply: CoachReply): PreviewItem[] {
  return (reply.plan_changes ?? []).map((c) => {
    const tpl = state.templates.find((t) => t.id === c.workout || t.name === c.workout);
    const ex = EXERCISE_BY_ID[c.exercise];
    const name = ex?.name ?? c.exercise;
    const has = tpl?.items.some((i) => i.exerciseId === c.exercise);
    const rx = [c.sets && `${c.sets} sets`, c.repMin && c.repMax && `${c.repMin}–${c.repMax} reps`, c.restSec && `${c.restSec}s rest`].filter(Boolean).join(', ');
    if (!tpl) return { change: c, ok: false, text: `Unknown workout "${c.workout}"` };
    switch (c.type) {
      case 'update_exercise':
        return { change: c, ok: !!has, text: has ? `${tpl.name}: ${name} → ${rx}` : `${tpl.name}: ${name} isn't in this workout` };
      case 'replace_exercise': {
        const w = c.with ? EXERCISE_BY_ID[c.with] : undefined;
        return { change: c, ok: !!has && !!w, text: has && w ? `${tpl.name}: replace ${name} with ${w.name}` : `${tpl.name}: can't replace ${c.exercise} with ${c.with}` };
      }
      case 'add_exercise':
        return { change: c, ok: !!ex, text: ex ? `${tpl.name}: add ${name}${rx ? ` (${rx})` : ''}` : `Unknown exercise "${c.exercise}"` };
      case 'remove_exercise':
        return { change: c, ok: !!has, text: has ? `${tpl.name}: remove ${name}` : `${tpl.name}: ${name} isn't in this workout` };
      default:
        return { change: c, ok: false, text: `Unknown change type "${(c as PlanChange).type}"` };
    }
  });
}

export function applyReply(state: AppState, reply: CoachReply, raw: string, accepted: PreviewItem[]): AppState {
  let templates = state.templates;
  for (const { change: c } of accepted) {
    templates = templates.map((t) => {
      if (t.id !== c.workout && t.name !== c.workout) return t;
      const patch = (i: TemplateItem): TemplateItem => ({
        ...i,
        sets: c.sets ?? i.sets,
        repMin: c.repMin ?? i.repMin,
        repMax: c.repMax ?? i.repMax,
        restSec: c.restSec ?? i.restSec,
      });
      switch (c.type) {
        case 'update_exercise':
          return { ...t, items: t.items.map((i) => (i.exerciseId === c.exercise ? patch(i) : i)) };
        case 'replace_exercise':
          return { ...t, items: t.items.map((i) => (i.exerciseId === c.exercise ? patch({ ...i, exerciseId: c.with! }) : i)) };
        case 'add_exercise':
          return { ...t, items: [...t.items, { exerciseId: c.exercise, sets: c.sets ?? 3, repMin: c.repMin ?? 8, repMax: c.repMax ?? 12, restSec: c.restSec ?? 90 }] };
        case 'remove_exercise':
          return { ...t, items: t.items.filter((i) => i.exerciseId !== c.exercise) };
      }
      return t;
    });
  }
  const next = reply.next_checkin_days ? new Date(Date.now() + reply.next_checkin_days * DAY).toISOString() : undefined;
  return {
    ...state,
    templates,
    coach: {
      weeklyKm: reply.run_targets?.weekly_km ?? state.coach.weeklyKm,
      runNotes: reply.run_targets?.notes ?? state.coach.runNotes,
      focus: reply.focus?.length ? reply.focus : state.coach.focus,
      nextCheckIn: next ?? state.coach.nextCheckIn,
    },
    coachLog: [
      ...state.coachLog,
      {
        id: uid(),
        date: new Date().toISOString(),
        summary: reply.summary ?? '(no summary)',
        notesForNext: reply.notes_for_next_time,
        changes: [
          ...accepted.map((a) => a.text),
          ...(reply.run_targets?.weekly_km ? [`run target ${reply.run_targets.weekly_km} km/week`] : []),
        ],
        raw,
      },
    ],
    programStart: accepted.length && !state.programStart ? new Date().toISOString() : state.programStart,
  };
}
