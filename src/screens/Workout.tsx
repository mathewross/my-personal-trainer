import { useEffect, useState } from 'react';
import { setState, useStore } from '../store';
import { EXERCISE_BY_ID, PATTERN_LABEL, alternativesFor, isAvailable, type EquipmentId } from '../data/exercises';
import { buildEntry, progressionTarget } from '../lib/coach';
import type { LoggedExercise, Session } from '../types';

function updateSession(id: string, fn: (s: Session) => Session) {
  setState((st) => ({ ...st, sessions: st.sessions.map((s) => (s.id === id ? fn(s) : s)) }));
}

export function Workout({ sessionId, onMinimize }: { sessionId: string; onMinimize: () => void }) {
  const state = useStore((s) => s);
  const session = state.sessions.find((s) => s.id === sessionId);
  const [rest, setRest] = useState<{ end: number; total: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    if (!rest) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= rest.end) {
        navigator.vibrate?.([200, 100, 200]);
        setRest(null);
      }
    }, 250);
    return () => clearInterval(t);
  }, [rest]);

  if (!session) return null;
  const previous = state.sessions.filter((s) => s.id !== session.id);

  const setEntry = (i: number, fn: (e: LoggedExercise) => LoggedExercise) =>
    updateSession(session.id, (s) => ({ ...s, entries: s.entries.map((e, j) => (j === i ? fn(e) : e)) }));

  const toggleSet = (i: number, k: number) => {
    const entry = session.entries[i];
    const wasDone = entry.sets[k].done;
    setEntry(i, (e) => ({ ...e, sets: e.sets.map((st, j) => (j === k ? { ...st, done: !st.done } : st)) }));
    if (!wasDone) {
      setRest({ end: Date.now() + entry.restSec * 1000, total: entry.restSec });
      setNow(Date.now());
      const allDone = entry.sets.every((st, j) => (j === k ? true : st.done));
      if (allDone && i < session.entries.length - 1) setOpen(i + 1);
    }
  };

  const finish = () => {
    const tplIndex = state.templates.findIndex((t) => t.id === session.templateId);
    setState((st) => ({
      ...st,
      activeSessionId: undefined,
      programStart: st.programStart ?? session.date,
      nextTemplate: tplIndex >= 0 ? (tplIndex + 1) % st.templates.length : st.nextTemplate,
      sessions: st.sessions.map((s) => (s.id === session.id ? { ...s, finished: true } : s)),
    }));
  };

  const discard = () => {
    if (!confirm('Discard this workout? Nothing will be saved.')) return;
    setState((st) => ({
      ...st,
      activeSessionId: undefined,
      sessions: st.sessions.filter((s) => s.id !== session.id),
    }));
  };

  const doneSets = session.entries.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const totalSets = session.entries.reduce((a, e) => a + e.sets.length, 0);
  const remaining = rest ? Math.max(0, Math.ceil((rest.end - now) / 1000)) : 0;

  return (
    <div className="screen workout">
      <header className="workout-head">
        <button className="ghost small-btn" onClick={onMinimize}>‹ Back</button>
        <div>
          <h2>{session.templateName}</h2>
          <div className="progress"><div style={{ width: `${(doneSets / totalSets) * 100}%` }} /></div>
        </div>
        <span className="muted small">{doneSets}/{totalSets}</span>
      </header>

      {session.entries.map((entry, i) => {
        const ex = EXERCISE_BY_ID[entry.exerciseId];
        const target = progressionTarget(previous, entry.exerciseId, entry.repMin, entry.repMax);
        const complete = entry.sets.every((s) => s.done);
        const swapped = entry.exerciseId !== entry.plannedId;
        const isOpen = open === i;
        return (
          <div key={i} className={`card exercise ${complete ? 'complete' : ''}`}>
            <button className="exercise-head" onClick={() => setOpen(isOpen ? -1 : i)}>
              <div>
                <h3>{complete ? '✓ ' : ''}{ex?.name ?? entry.exerciseId}</h3>
                <p className="muted small">
                  {entry.sets.length} × {entry.repMin}–{entry.repMax} · rest {Math.round(entry.restSec / 60 * 10) / 10} min
                  {swapped && ` · swapped for ${EXERCISE_BY_ID[entry.plannedId]?.name}`}
                </p>
              </div>
              <span className="chev">{isOpen ? '▾' : '▸'}</span>
            </button>

            {isOpen && (
              <>
                <p className={`hint ${target.kind}`}>{target.message}</p>
                {ex?.cue && <p className="muted small">{ex.cue}</p>}
                <div className="sets">
                  <div className="set-row head small muted"><span>Set</span><span>kg</span><span>Reps</span><span /></div>
                  {entry.sets.map((st, k) => (
                    <div key={k} className={`set-row ${st.done ? 'done' : ''}`}>
                      <span className="muted">{k + 1}</span>
                      <input
                        type="number" inputMode="decimal" step="0.5" value={st.weight}
                        onChange={(e) => setEntry(i, (en) => ({ ...en, sets: en.sets.map((x, j) => (j >= k && !x.done ? { ...x, weight: Number(e.target.value) } : x)) }))}
                      />
                      <div className="stepper">
                        <button onClick={() => setEntry(i, (en) => ({ ...en, sets: en.sets.map((x, j) => (j === k ? { ...x, reps: Math.max(0, x.reps - 1) } : x)) }))}>−</button>
                        <span>{st.reps}</span>
                        <button onClick={() => setEntry(i, (en) => ({ ...en, sets: en.sets.map((x, j) => (j === k ? { ...x, reps: x.reps + 1 } : x)) }))}>+</button>
                      </div>
                      <button className={`check ${st.done ? 'on' : ''}`} onClick={() => toggleSet(i, k)} aria-label="Mark set done">✓</button>
                    </div>
                  ))}
                </div>
                <div className="row">
                  <button className="ghost" onClick={() => setEntry(i, (e) => ({ ...e, sets: [...e.sets, { ...e.sets[e.sets.length - 1], done: false }] }))}>+ Set</button>
                  <button className="ghost" onClick={() => setSwapFor(i)}>⇄ Alternative</button>
                </div>
              </>
            )}
          </div>
        );
      })}

      <div className="row end">
        <button className="ghost danger" onClick={discard}>Discard</button>
        <button className="primary big" onClick={finish}>Finish workout</button>
      </div>

      {rest && (
        <div className="rest-bar" onClick={() => setRest(null)}>
          <div className="fill" style={{ width: `${(remaining / rest.total) * 100}%` }} />
          <span>Rest {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
          <span className="small">
            <button onClick={(e) => { e.stopPropagation(); setRest({ ...rest, end: rest.end + 30000, total: rest.total + 30 }); }}>+30s</button>
            <button onClick={() => setRest(null)}>Skip</button>
          </span>
        </div>
      )}

      {swapFor !== null && (
        <SwapSheet
          entry={session.entries[swapFor]}
          owned={state.equipment}
          onClose={() => setSwapFor(null)}
          onPick={(id) => {
            const old = session.entries[swapFor];
            setEntry(swapFor, () => buildEntry(previous, id, old.plannedId, { ...old, sets: old.sets.length }));
            setSwapFor(null);
          }}
        />
      )}
    </div>
  );
}

function SwapSheet({ entry, owned, onClose, onPick }: {
  entry: LoggedExercise;
  owned: EquipmentId[];
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const planned = EXERCISE_BY_ID[entry.plannedId];
  const options = [planned, ...alternativesFor(entry.plannedId, owned)].filter(
    (e) => e && e.id !== entry.exerciseId
  );
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Alternatives · {planned ? PATTERN_LABEL[planned.pattern] : ''}</h3>
        <p className="muted small">Same sets and rep range. Sticking with one choice makes progress easier to track.</p>
        {options.map((o) => {
          const ok = isAvailable(o, owned);
          return (
            <button key={o.id} className={`option ${ok ? '' : 'unavailable'}`} onClick={() => onPick(o.id)}>
              <span>{o.name}{o.id === entry.plannedId ? ' (planned)' : ''}</span>
              {!ok && <span className="tiny muted">not in your gym</span>}
            </button>
          );
        })}
        <button className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
