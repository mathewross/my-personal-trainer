import { useState } from 'react';
import { getState, setState, uid, useStore } from '../store';
import { DAY_SHORT, fmtDate, formatDuration, formatPace, prepareEntry, todayIndex, weeklyPlan } from '../lib/coach';
import { MUSCLE_BY_ID, primaryMuscles, type MuscleId } from '../data/muscles';
import { allPrs, dayKey, estimateMinutes, weekStreak } from '../lib/stats';
import { EXERCISE_BY_ID } from '../data/exercises';
import { Icon } from '../components/Icon';
import { Ring } from '../components/charts';
import { openExercise } from './ExerciseDetail';
import { WeighInCard } from './Body';
import type { Session } from '../types';
import type { Tab } from '../App';
import { analyze } from '../lib/insights';
import { InsightCard } from './Coach';
import { isStandalone, promptInstall, useCanInstall } from '../lib/install';
import { inAndroidApp } from '../lib/native';

/** Start a workout from a template, or an empty custom one when templateIndex is -1. */
export function startSession(templateIndex: number, date?: Date) {
  const s = getState();
  const tpl = templateIndex === -1 ? { id: 'custom', name: 'Custom workout', items: [] } : s.templates[templateIndex];
  if (!tpl) return;
  if (s.activeSessionId) { alert('Finish or discard the workout in progress first.'); return; }
  const session: Session = {
    id: uid(),
    date: (date ?? new Date()).toISOString(),
    backdated: date ? true : undefined,
    templateId: tpl.id,
    templateName: tpl.name,
    entries: tpl.items.map((it) => prepareEntry(s, it)),
    finished: false,
  };
  setState((st) => ({ ...st, sessions: [...st.sessions, session], activeSessionId: session.id }));
  window.dispatchEvent(new Event('mpt:open-workout'));
}

/** Sheet for logging a workout you did earlier (before using the app, or forgot to log). */
export function PastWorkoutSheet({ onClose }: { onClose: () => void }) {
  const templates = useStore((s) => s.templates);
  const yesterday = new Date(Date.now() - 86400000);
  const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const [tpl, setTpl] = useState(0);
  const [date, setDate] = useState(local(yesterday));
  const [time, setTime] = useState('18:00');
  const when = new Date(`${date}T${time || '12:00'}:00`);
  const valid = !isNaN(when.getTime()) && when.getTime() <= Date.now();
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Log a past workout</h3>
        <p className="muted small">Pick the workout closest to what you did. You can then swap, add or remove exercises and enter your weights and reps. Only ticked sets are saved.</p>
        <div className="chips">
          {templates.map((t, i) => <button key={t.id} className={`chip ${tpl === i ? 'on' : ''}`} onClick={() => setTpl(i)}>{t.name}</button>)}
          <button className={`chip ${tpl === -1 ? 'on' : ''}`} onClick={() => setTpl(-1)}>Custom</button>
        </div>
        <div className="row">
          <label>Date<input type="date" value={date} max={local(new Date())} onChange={(e) => setDate(e.target.value)} /></label>
          <label>Time<input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
        </div>
        <button className="primary big" disabled={!valid} onClick={() => { onClose(); startSession(tpl, when); }}>Enter sets</button>
        <button className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

export function templateMuscles(items: { exerciseId: string }[]) {
  const seen = new Set<MuscleId>();
  for (const it of items) for (const m of primaryMuscles(it.exerciseId)) seen.add(m);
  return [...seen];
}

export function Today({ onLogRun, onResume, onCheckIn, go }: { onLogRun: () => void; onResume: () => void; onCheckIn: () => void; go: (t: Tab) => void }) {
  const state = useStore((s) => s);
  const plan = weeklyPlan(state);
  const today = todayIndex();
  const slot = plan[today];
  const active = state.sessions.find((s) => s.id === state.activeSessionId);

  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - today);
  const thisWeek = (iso: string) => new Date(iso) >= weekStart;
  const finished = state.sessions.filter((s) => s.finished);
  const liftsDone = finished.filter((s) => thisWeek(s.date)).length;
  const runsThisWeek = state.runs.filter((r) => thisWeek(r.date));
  const kmThisWeek = runsThisWeek.reduce((a, r) => a + r.distanceKm, 0);
  const liftsPlanned = plan.filter((p) => p.kind === 'lift').length;
  const runsPlanned = plan.filter((p) => p.kind === 'run').length;
  const streak = weekStreak(state);

  const doneOn = (day: number) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + day);
    const k = dayKey(d);
    return { lift: finished.some((s) => dayKey(s.date) === k), run: state.runs.some((r) => dayKey(r.date) === k) };
  };

  const lastRun = state.runs[state.runs.length - 1];
  const canInstall = useCanInstall();
  const top = analyze(state).filter((i) => i.level !== 'good').slice(0, 2);
  const greeting = state.profile.name ? `Hi ${state.profile.name}` : 'Hi there';
  const recentPrs = allPrs(state.sessions).filter((p) => Date.now() - new Date(p.date).getTime() < 14 * 86400000).slice(0, 3);
  const [choice, setChoice] = useState<number | null>(null);
  const [liftInstead, setLiftInstead] = useState(false);
  const chosenIndex = choice ?? state.nextTemplate % Math.max(1, state.templates.length);
  const chosen = chosenIndex === -1 ? undefined : state.templates[chosenIndex];
  const nextMuscles = chosen ? templateMuscles(chosen.items) : [];
  const [past, setPast] = useState(false);

  return (
    <div className="screen">
      <header className="hero row between">
        <div>
          <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{greeting}</h1>
        </div>
        <button className="ghost icon-btn" aria-label="Settings" onClick={() => go('me')}><Icon name="settings" size={22} /></button>
      </header>

      {canInstall && (
        <div className="card row between">
          <span className="small">Install this as an app on your phone for full-screen, offline use.</span>
          <button className="primary" onClick={promptInstall}>Install</button>
        </div>
      )}

      {!canInstall && !inAndroidApp() && !isStandalone() && /Android/i.test(navigator.userAgent) && (
        <div className="card row between">
          <span className="small">Get the Android app for full-screen use.</span>
          <a className="primary" href="my-personal-trainer.apk" download>Download</a>
        </div>
      )}

      {!state.onboarded && (
        <div className="card accent">
          <h2>Welcome 👋</h2>
          <p className="muted small">A few one-off steps so the plan and coaching fit you:</p>
          <ol className="setup small">
            <li className={state.profile.heightCm && state.profile.weightKg ? 'done' : ''}><button className="link" onClick={() => go('me')}>Profile, goals, available days and gym equipment</button></li>
            <li className={state.runs.length ? 'done' : ''}><button className="link" onClick={() => go('runs')}>Import your run history</button> (Strava or Garmin export)</li>
            <li className={state.checkIns.length ? 'done' : ''}><button className="link" onClick={onCheckIn}>First check-in</button>: weight and optional photos</li>
            <li className={state.coachLog.length ? 'done' : ''}><button className="link" onClick={() => go('coach')}>Set up your Claude project and send the initial assessment</button></li>
          </ol>
          <button className="ghost small-btn" onClick={() => setState((s) => ({ ...s, onboarded: true }))}>Hide this</button>
        </div>
      )}

      {active ? (
        <div className="card hero-card">
          <p className="eyebrow">Workout in progress</p>
          <h2>{active.templateName}</h2>
          <p className="muted small">{active.entries.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)} of {active.entries.reduce((a, e) => a + e.sets.length, 0)} sets done · started {new Date(active.date).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</p>
          <button className="primary big" onClick={onResume}>Resume workout</button>
        </div>
      ) : (
        <div className="card hero-card">
          <p className="eyebrow">Today · {slot.kind === 'rest' ? 'Rest day' : slot.kind === 'run' ? 'Run day' : 'Lift day'}</p>
          {slot.kind === 'run' && !liftInstead ? (
            <>
              <h2>Run day</h2>
              <p className="muted small">Keep most runs easy: you should be able to talk in full sentences.{state.coach.weeklyKm ? ` Target this week: ${state.coach.weeklyKm} km.` : ''}</p>
              <button className="primary big" onClick={onLogRun}><Icon name="plus" />Log a run</button>
              <button className="ghost" onClick={() => setLiftInstead(true)}>Lift instead</button>
            </>
          ) : (
            <>
              <div className="chips" style={{ margin: '2px 0 10px' }}>
                {state.templates.map((t, i) => (
                  <button key={t.id} className={`chip ${chosenIndex === i ? 'on' : ''}`} onClick={() => setChoice(i)}>
                    {t.name}{i === state.nextTemplate % state.templates.length ? ' · next' : ''}
                  </button>
                ))}
                <button className={`chip ${chosenIndex === -1 ? 'on' : ''}`} onClick={() => setChoice(-1)}>Custom</button>
              </div>
              {chosen ? (
                <>
                  <h2>{chosen.name}</h2>
                  <p className="muted small">{chosen.items.length} exercises · ~{estimateMinutes(chosen.items)} min{chosen.focus ? ` · ${chosen.focus}` : ''}</p>
                  {nextMuscles.length > 0 && <div className="muscle-chips">{nextMuscles.map((m) => <span key={m} className="primary-m">{MUSCLE_BY_ID[m].label}</span>)}</div>}
                  {chosenIndex !== state.nextTemplate % state.templates.length && <p className="tiny muted">Doing this one moves the rotation on, so the other workout comes up next.</p>}
                </>
              ) : (
                <>
                  <h2>Custom workout</h2>
                  <p className="muted small">Start empty and add whatever exercises you do. It's saved to your history and progress, but doesn't change the A/B rotation.</p>
                </>
              )}
              {slot.kind === 'rest' && <p className="muted small">Not a planned day, but if you've got time, go for it. Missed a session? Just carry on with the next one.</p>}
              <button className="primary big" onClick={() => startSession(chosenIndex)}><Icon name="dumbbell" />Start {chosen ? chosen.name : 'custom workout'}</button>
              <button className="ghost" onClick={liftInstead ? () => setLiftInstead(false) : onLogRun}>{liftInstead ? 'Back to run day' : 'Log a run instead'}</button>
            </>
          )}
        </div>
      )}

      <WeighInCard />

      <div className="card">
        <div className="card-head">
          <h3>This week</h3>
          {streak > 0 && <span className="pill gold"><Icon name="flame" size={13} />{streak} week streak</span>}
        </div>
        <div className="week">
          {plan.map((p) => {
            const d = doneOn(p.day);
            const done = d.lift || d.run;
            const kind = d.lift ? 'lift' : d.run ? 'run' : p.kind;
            return (
              <div key={p.day} className={`day ${kind} ${done ? 'done' : ''} ${p.day === today ? 'today' : ''}`}>
                <span className="tiny muted">{DAY_SHORT[p.day]}</span>
                <span className="dot" title={!done && p.day < today && p.kind !== 'rest' ? 'Missed' : undefined}>{done ? <Icon name="check" size={16} /> : p.kind === 'lift' ? <Icon name="dumbbell" size={15} /> : p.kind === 'run' ? <Icon name="route" size={15} /> : null}</span>
                <span className="tiny muted">{d.lift && d.run ? 'Both' : d.lift ? 'Lift' : d.run ? 'Run' : p.kind === 'lift' ? p.label.replace('Workout ', '') : p.kind === 'run' ? 'Run' : ''}</span>
              </div>
            );
          })}
        </div>
        <div className="row between" style={{ marginTop: 8 }}>
          <div className="row tight"><Ring value={liftsDone} max={liftsPlanned}>{liftsDone}/{liftsPlanned}</Ring><span className="small muted">lifts</span></div>
          <div className="row tight"><Ring value={runsThisWeek.length} max={runsPlanned} color="var(--run)">{runsThisWeek.length}/{runsPlanned}</Ring><span className="small muted">runs</span></div>
          <div className="right"><b className="num" style={{ fontSize: 22 }}>{kmThisWeek.toFixed(1)}</b><span className="small muted"> km</span>{state.coach.weeklyKm ? <p className="tiny muted" style={{ margin: 0 }}>of {state.coach.weeklyKm} km target</p> : null}</div>
        </div>
        <button className="link small" style={{ marginTop: 10 }} onClick={() => setPast(true)}>+ Log a workout you did earlier</button>
      </div>

      {state.coach.focus?.length ? (
        <div className="card">
          <p className="eyebrow">Coach focus</p>
          <ul className="focus">{state.coach.focus.map((f, i) => <li key={i}>{f}</li>)}</ul>
        </div>
      ) : null}

      {top.map((i) => <InsightCard key={i.id} i={i} />)}
      {top.length > 0 && <button className="link small" onClick={() => go('coach')}>See full review →</button>}

      {recentPrs.length > 0 && (
        <div className="card">
          <div className="card-head"><h3>Recent records</h3><button className="link small" onClick={() => go('progress')}>All progress →</button></div>
          <div className="list">
            {recentPrs.map((p, i) => (
              <button key={i} className="list-row" onClick={() => openExercise(p.exerciseId)}>
                <span className="avatar gold"><Icon name="trophy" size={18} /></span>
                <div className="grow"><p><b>{EXERCISE_BY_ID[p.exerciseId]?.name}</b></p><p className="tiny muted">{fmtDate(p.date)} · {p.point.topWeight} kg × {p.point.topReps}</p></div>
                <span className="chev"><Icon name="chevron" size={18} /></span>
              </button>
            ))}
          </div>
        </div>
      )}

      {lastRun && (
        <button className="card list-row" style={{ borderTop: '1px solid var(--line)' }} onClick={() => go('runs')}>
          <span className="avatar run"><Icon name="route" size={18} /></span>
          <div className="grow"><p className="tiny muted">Last run · {fmtDate(lastRun.date)}</p><p><b>{lastRun.distanceKm} km</b> <span className="muted small">· {formatDuration(lastRun.durationSec)} · {formatPace(lastRun.distanceKm, lastRun.durationSec)}</span></p></div>
          <span className="chev"><Icon name="chevron" size={18} /></span>
        </button>
      )}
      {past && <PastWorkoutSheet onClose={() => setPast(false)} />}
    </div>
  );
}
