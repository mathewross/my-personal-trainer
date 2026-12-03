import { getState, setState, uid, useStore } from '../store';
import { DAY_SHORT, fmtDate, formatPace, prepareEntry, todayIndex, weeklyPlan } from '../lib/coach';
import type { Session } from '../types';
import type { Tab } from '../App';
import { analyze } from '../lib/insights';
import { InsightCard } from './Coach';
import { isStandalone, promptInstall, useCanInstall } from '../lib/install';
import { inAndroidApp } from '../lib/native';

export function startSession(templateIndex: number) {
  const s = getState();
  const tpl = s.templates[templateIndex];
  if (!tpl) return;
  const session: Session = {
    id: uid(),
    date: new Date().toISOString(),
    templateId: tpl.id,
    templateName: tpl.name,
    entries: tpl.items.map((it) => prepareEntry(s, it)),
    finished: false,
  };
  setState((st) => ({ ...st, sessions: [...st.sessions, session], activeSessionId: session.id }));
  window.dispatchEvent(new Event('mpt:open-workout'));
}

export function Today({ onLogRun, onResume, onCheckIn, go }: { onLogRun: () => void; onResume: () => void; onCheckIn: () => void; go: (t: Tab) => void }) {
  const state = useStore((s) => s);
  const plan = weeklyPlan(state);
  const today = todayIndex();
  const slot = plan[today];
  const next = state.templates[state.nextTemplate % state.templates.length];
  const active = state.sessions.find((s) => s.id === state.activeSessionId);

  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - today);
  const thisWeek = (iso: string) => new Date(iso) >= weekStart;
  const liftsDone = state.sessions.filter((s) => s.finished && thisWeek(s.date)).length;
  const runsThisWeek = state.runs.filter((r) => thisWeek(r.date));
  const kmThisWeek = runsThisWeek.reduce((a, r) => a + r.distanceKm, 0);
  const liftsPlanned = plan.filter((p) => p.kind === 'lift').length;
  const runsPlanned = plan.filter((p) => p.kind === 'run').length;

  const lastRun = state.runs[state.runs.length - 1];
  const canInstall = useCanInstall();
  const top = analyze(state).filter((i) => i.level !== 'good').slice(0, 2);
  const greeting = state.profile.name ? `Hi ${state.profile.name}` : 'Hi there';

  return (
    <div className="screen">
      <header className="hero row between">
        <div>
          <p className="muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{greeting}</h1>
        </div>
        <button className="ghost icon-btn" aria-label="Settings" onClick={() => go('me')}>⚙</button>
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
        <div className="card accent">
          <h2>Workout in progress</h2>
          <p className="muted">{active.templateName} · started {fmtDate(active.date)}</p>
          <button className="primary big" onClick={onResume}>
            Resume
          </button>
        </div>
      ) : (
        <div className="card accent">
          <p className="eyebrow">Today · {slot.kind === 'rest' ? 'Rest day' : slot.kind === 'run' ? 'Run day' : 'Lift day'}</p>
          {slot.kind === 'run' ? (
            <>
              <h2>Run day</h2>
              <p className="muted">Keep most runs easy — you should be able to talk in full sentences.</p>
              <button className="primary big" onClick={onLogRun}>Log a run</button>
              <button className="ghost" onClick={() => startSession(state.nextTemplate)}>Lift instead: {next?.name}</button>
            </>
          ) : (
            <>
              <h2>{next?.name}</h2>
              <p className="muted">{next?.focus} · {next?.items.length} exercises</p>
              {slot.kind === 'rest' && <p className="muted small">Not a planned day, but if you've got time, go for it. Missed a session? Just carry on with the next one.</p>}
              <button className="primary big" onClick={() => startSession(state.nextTemplate)}>Start workout</button>
              <button className="ghost" onClick={onLogRun}>Log a run instead</button>
            </>
          )}
        </div>
      )}

      {state.coach.focus?.length ? (
        <div className="card">
          <p className="eyebrow">Coach focus</p>
          <ul className="focus">{state.coach.focus.map((f, i) => <li key={i}>{f}</li>)}</ul>
        </div>
      ) : null}

      {top.map((i) => <InsightCard key={i.id} i={i} />)}
      {top.length > 0 && <button className="link small" onClick={() => go('coach')}>See full review →</button>}

      <div className="stats">
        <div className="stat"><span className="num">{liftsDone}<small>/{liftsPlanned}</small></span><span className="muted small">lifts this week</span></div>
        <div className="stat"><span className="num">{runsThisWeek.length}<small>/{runsPlanned}</small></span><span className="muted small">runs this week</span></div>
        <div className="stat"><span className="num">{kmThisWeek.toFixed(1)}</span><span className="muted small">km this week</span></div>
      </div>

      <div className="card">
        <h3>This week</h3>
        <div className="week">
          {plan.map((p) => (
            <div key={p.day} className={`day ${p.kind} ${p.day === today ? 'today' : ''}`}>
              <span className="small">{DAY_SHORT[p.day]}</span>
              <span className="dot" />
              <span className="tiny">{p.kind === 'lift' ? p.label.replace('Workout ', '') : p.kind === 'run' ? 'Run' : ''}</span>
            </div>
          ))}
        </div>
        <p className="muted small">Change your available days in <b>Me</b>.</p>
      </div>

      {lastRun && (
        <div className="card">
          <h3>Last run</h3>
          <p>{fmtDate(lastRun.date)} · {lastRun.distanceKm} km · {formatPace(lastRun.distanceKm, lastRun.durationSec)}</p>
        </div>
      )}
    </div>
  );
}
