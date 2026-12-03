import { useState } from 'react';
import { setState, useStore } from '../store';
import { EXERCISE_BY_ID } from '../data/exercises';
import { musclesFor, type MuscleId } from '../data/muscles';
import { fmtDate, sessionVolume } from '../lib/coach';
import { activityDays, allPrs, exerciseHistory, muscleTarget, performedExercises, startOfWeek, weekStreak, weeklyMuscleSets, weeklySeries } from '../lib/stats';
import { ActivityCalendar, BarChart, Spark } from '../components/charts';
import { MuscleMap } from '../components/MuscleMap';
import { Icon } from '../components/Icon';
import { openExercise } from './ExerciseDetail';
import { Body } from './Body';
import { PastWorkoutSheet } from './Today';

type Seg = 'overview' | 'strength' | 'body';

export function History({ onCheckIn }: { onCheckIn: () => void }) {
  const [seg, setSeg] = useState<Seg>('overview');
  return (
    <div className="screen">
      <header className="hero"><h1>Progress</h1></header>
      <div className="segment">
        <button className={seg === 'overview' ? 'on' : ''} onClick={() => setSeg('overview')}>Overview</button>
        <button className={seg === 'strength' ? 'on' : ''} onClick={() => setSeg('strength')}>Strength</button>
        <button className={seg === 'body' ? 'on' : ''} onClick={() => setSeg('body')}>Body</button>
      </div>
      {seg === 'overview' ? <Overview /> : seg === 'strength' ? <Strength /> : <Body onCheckIn={onCheckIn} />}
    </div>
  );
}

const kgShort = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v)));

function Overview() {
  const state = useStore((s) => s);
  const sessions = state.sessions.filter((s) => s.finished);
  const now = Date.now();
  const monthStart = new Date(now - 30 * 86400000);
  const inMonth = (iso: string) => new Date(iso) >= monthStart;
  const monthSessions = sessions.filter((s) => inMonth(s.date));
  const monthVolume = monthSessions.reduce((a, s) => a + sessionVolume(s), 0);
  const prs = allPrs(state.sessions);
  const monthPrs = prs.filter((p) => inMonth(p.date)).length;
  const monthKm = state.runs.filter((r) => inMonth(r.date)).reduce((a, r) => a + r.distanceKm, 0);
  const streak = weekStreak(state);

  const sets = weeklyMuscleSets(state.sessions, now);
  const sources: Partial<Record<MuscleId, string[]>> = {};
  const cutoff = now - 28 * 86400000;
  for (const s of sessions) if (new Date(s.date).getTime() >= cutoff)
    for (const e of s.entries) if (e.sets.some((x) => x.done))
      for (const m of Object.keys(musclesFor(e.exerciseId)) as MuscleId[]) {
        const name = EXERCISE_BY_ID[e.exerciseId]?.name ?? e.exerciseId;
        if (!(sources[m] ??= []).includes(name)) sources[m]!.push(name);
      }

  const weeks = weeklySeries(sessions, (s) => s.date, sessionVolume, 12);
  const thisWeek = startOfWeek().getTime();
  const days = activityDays(state, 16);

  return (
    <>
      <div className="stats two">
        <Tile icon="dumbbell" label="Workouts · 30 days" value={String(monthSessions.length)} />
        <Tile icon="bolt" label="Volume · 30 days" value={kgShort(monthVolume)} unit="kg" />
        <Tile icon="trophy" label="PRs · 30 days" value={String(monthPrs)} gold />
        <Tile icon="route" label="Running · 30 days" value={monthKm.toFixed(1)} unit="km" />
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Consistency</h3>
          {streak > 0 ? <span className="pill gold"><Icon name="flame" size={13} />{streak} week streak</span> : <span className="tiny muted">last 16 weeks</span>}
        </div>
        <ActivityCalendar days={days} />
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Muscles trained</h3>
          <span className="tiny muted">weekly sets, 4-week avg</span>
        </div>
        {sessions.length ? (
          <MuscleMap sets={sets} targetFor={(m) => muscleTarget(state, m)} focus={state.focusMuscles} sources={sources} />
        ) : <p className="muted small">Finish a workout to see which muscles you're training and how close each is to the growth zone.</p>}
      </div>

      <div className="card">
        <div className="card-head"><h3>Weekly lifting volume</h3><span className="tiny muted">kg lifted</span></div>
        <BarChart
          ariaLabel="Weekly lifting volume, last 12 weeks"
          bars={weeks.map((w) => ({ label: `${w.start.getDate()}/${w.start.getMonth() + 1}`, value: w.value, current: w.start.getTime() === thisWeek, tip: `Week of ${fmtDate(w.start.toISOString())} · ${w.count} workout${w.count === 1 ? '' : 's'}` }))}
          format={(v) => (v < 1000 ? `${Math.round(v)}` : kgShort(v))}
        />
        <p className="tiny muted">Total weight × reps per week. A gradual upward trend means progressive overload is happening.</p>
      </div>

      {prs.length > 0 && (
        <div className="card">
          <div className="card-head"><h3>Personal records</h3><span className="tiny muted">{prs.length} total</span></div>
          <div className="list">
            {prs.slice(0, 6).map((p, i) => (
              <button key={i} className="list-row" onClick={() => openExercise(p.exerciseId)}>
                <span className="avatar gold"><Icon name="trophy" size={18} /></span>
                <div className="grow">
                  <p><b>{EXERCISE_BY_ID[p.exerciseId]?.name}</b></p>
                  <p className="tiny muted">{fmtDate(p.date)} · {p.kinds.includes('e1rm') ? 'Est. 1RM' : p.kinds.includes('weight') ? 'Heaviest' : 'Volume'}</p>
                </div>
                <b className="num small">{p.point.topWeight} kg × {p.point.topReps}</b>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function Tile({ icon, label, value, unit, gold }: { icon: Parameters<typeof Icon>[0]['name']; label: string; value: string; unit?: string; gold?: boolean }) {
  return (
    <div className="stat">
      <span className="lbl" style={gold ? { color: 'var(--gold)' } : undefined}><Icon name={icon} size={14} />{label}</span>
      <span className="num">{value}{unit && <small> {unit}</small>}</span>
    </div>
  );
}

function Strength() {
  const sessions = useStore((s) => s.sessions);
  const [past, setPast] = useState(false);
  const finished = sessions.filter((s) => s.finished);
  const performed = performedExercises(sessions);
  const [shown, setShown] = useState(15);

  const pastBtn = <button className="ghost" onClick={() => setPast(true)}><Icon name="plus" size={16} />Log a past workout</button>;
  const pastSheet = past && <PastWorkoutSheet onClose={() => setPast(false)} />;
  if (!performed.length) return <><div className="card empty"><Icon name="chart" size={32} /><p className="muted">Finish your first workout and your strength trends will show up here.</p></div>{pastBtn}{pastSheet}</>;

  return (
    <>
      <div className="card list">
        {performed.map((id) => {
          const h = exerciseHistory(sessions, id);
          const last = h[h.length - 1];
          const first = h[0];
          const change = h.length > 1 ? ((last.bestE1rm - first.bestE1rm) / first.bestE1rm) * 100 : 0;
          return (
            <button key={id} className="list-row" onClick={() => openExercise(id)}>
              <div className="grow">
                <p><b>{EXERCISE_BY_ID[id]?.name ?? id}</b>{h.some((p) => p.prs.length) && <Icon name="trophy" size={13} className="gold-ico" />}</p>
                <p className="tiny muted">{last.topWeight} kg × {last.topReps} · {h.length} session{h.length === 1 ? '' : 's'}</p>
              </div>
              <Spark values={h.slice(-10).map((p) => p.bestE1rm)} />
              <span className={`delta ${change > 0.5 ? 'up' : 'down'} small num`} style={{ minWidth: 44, textAlign: 'right' }}>{h.length > 1 ? `${change > 0 ? '+' : ''}${Math.round(change)}%` : 'new'}</span>
            </button>
          );
        })}
      </div>
      <p className="tiny muted">Trend line = estimated 1-rep max over your last 10 sessions. % change since you first logged it. Tap an exercise for the full chart and records.</p>

      <div className="section-row"><h3>Workouts</h3></div>
      {pastBtn}
      {pastSheet}
      {[...finished].reverse().slice(0, shown).map((s) => (
        <details key={s.id} className="card">
          <summary className="row between">
            <span><b>{s.templateName}</b> <span className="muted small">· {fmtDate(s.date)}</span></span>
            <span className="muted small">{Math.round(sessionVolume(s)).toLocaleString()} kg</span>
          </summary>
          <ul className="plain">
            {s.entries.map((e, i) => (
              <li key={i} className="small">
                <b>{EXERCISE_BY_ID[e.exerciseId]?.name}</b>: {e.sets.filter((x) => x.done).map((x) => `${x.weight}×${x.reps}`).join(', ') || <span className="muted">skipped</span>}
              </li>
            ))}
          </ul>
          <button className="ghost danger small-btn" onClick={() => confirm('Delete this workout from history?') && setState((st) => ({ ...st, sessions: st.sessions.filter((x) => x.id !== s.id) }))}>Delete</button>
        </details>
      ))}
      {finished.length > shown && <button className="ghost" onClick={() => setShown(shown + 20)}>Show more</button>}
    </>
  );
}

