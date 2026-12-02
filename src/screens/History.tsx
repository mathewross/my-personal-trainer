import { useState } from 'react';
import { setState, useStore } from '../store';
import { EXERCISE_BY_ID } from '../data/exercises';
import { e1rm, fmtDate, sessionVolume } from '../lib/coach';
import { Body } from './Body';

export function History({ onCheckIn }: { onCheckIn: () => void }) {
  const [seg, setSeg] = useState<'strength' | 'body'>('strength');
  return (
    <div className="screen">
      <header className="hero"><h1>Progress</h1></header>
      <div className="segment">
        <button className={seg === 'strength' ? 'on' : ''} onClick={() => setSeg('strength')}>Strength</button>
        <button className={seg === 'body' ? 'on' : ''} onClick={() => setSeg('body')}>Body & check-ins</button>
      </div>
      {seg === 'strength' ? <Strength /> : <Body onCheckIn={onCheckIn} />}
    </div>
  );
}

function Strength() {
  const sessions = useStore((s) => s.sessions).filter((s) => s.finished);
  const [exercise, setExercise] = useState<string>('');

  const performed = Array.from(new Set(sessions.flatMap((s) => s.entries.filter((e) => e.sets.some((x) => x.done)).map((e) => e.exerciseId))));
  const selected = exercise || performed[0] || '';

  const points = sessions
    .map((s) => {
      const e = s.entries.find((x) => x.exerciseId === selected);
      const done = e?.sets.filter((x) => x.done) ?? [];
      if (!done.length) return null;
      const best = Math.max(...done.map((x) => e1rm(x.weight, x.reps)));
      return { date: s.date, best, top: done.reduce((a, x) => (x.weight > a.weight ? x : a), done[0]) };
    })
    .filter((p): p is NonNullable<typeof p> => !!p);

  return (
    <>
      {performed.length > 0 ? (
        <div className="card">
          <select value={selected} onChange={(e) => setExercise(e.target.value)}>
            {performed.map((id) => <option key={id} value={id}>{EXERCISE_BY_ID[id]?.name ?? id}</option>)}
          </select>
          <Sparkline values={points.map((p) => p.best)} />
          <p className="muted small">Estimated 1-rep max per session (from your best set). Going up = getting stronger.</p>
          <ul className="plain">
            {[...points].reverse().slice(0, 6).map((p, i) => (
              <li key={i} className="row between small"><span>{fmtDate(p.date)}</span><span>{p.top.weight} kg × {p.top.reps}</span><span className="muted">e1RM {p.best.toFixed(1)}</span></li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="card"><p className="muted">Finish your first workout and your progress charts will show up here.</p></div>
      )}

      <h3 className="section">Workouts</h3>
      {[...sessions].reverse().map((s) => (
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
    </>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <p className="muted small">Log this exercise a couple of times to see a trend.</p>;
  const w = 300, h = 80, pad = 6;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [pad + (i * (w - 2 * pad)) / (values.length - 1), h - pad - ((v - min) / span) * (h - 2 * pad)]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="spark" role="img" aria-label="Strength trend">
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill="var(--accent)" />)}
    </svg>
  );
}
