import { useEffect, useState } from 'react';
import { setState, useStore } from '../store';
import { EXERCISE_BY_ID, PATTERN_LABEL, alternativesFor, isAvailable, type EquipmentId } from '../data/exercises';
import { buildEntry, lastPerformance, progressionTarget } from '../lib/coach';
import { bests, score } from '../lib/stats';
import { Icon } from '../components/Icon';
import { fmtRest } from '../lib/stats';
import { openExercise } from './ExerciseDetail';
import { ExerciseDemo } from '../components/ExerciseDemo';
import { ExercisePicker } from './Plan';
import type { LoggedExercise, Session } from '../types';

function updateSession(id: string, fn: (s: Session) => Session) {
  setState((st) => ({ ...st, sessions: st.sessions.map((s) => (s.id === id ? fn(s) : s)) }));
}

/** Drop superset ids that only one exercise still has. */
function tidySupersets(entries: LoggedExercise[]): LoggedExercise[] {
  const count: Record<string, number> = {};
  entries.forEach((e) => { if (e.superset) count[e.superset] = (count[e.superset] ?? 0) + 1; });
  return entries.map((e) => (e.superset && count[e.superset] < 2 ? { ...e, superset: undefined } : e));
}

/**
 * Put an exercise into the superset of entry `i` (creating one if needed). `from` is the index of an exercise
 * already in the workout, which is moved out of its place; otherwise `fresh` is added. Members are kept together.
 */
function addToSuperset(entries: LoggedExercise[], i: number, pick: { from: number } | { fresh: LoggedExercise }) {
  const gid = entries[i].superset ?? Math.random().toString(36).slice(2, 8);
  const arr = entries.map((e, j) => (j === i ? { ...e, superset: gid } : e));
  const anchor = arr[i];
  let moving: LoggedExercise;
  if ('from' in pick) { moving = { ...arr[pick.from], superset: gid }; arr.splice(pick.from, 1); }
  else moving = { ...pick.fresh, superset: gid };
  let last = -1;
  arr.forEach((e, j) => { if (e.superset === gid) last = j; });
  arr.splice(last + 1, 0, moving);
  return { entries: tidySupersets(arr), anchorIndex: arr.indexOf(anchor), movedIndex: arr.indexOf(moving) };
}

/** Consecutive runs of entries: a lone exercise, or the members of one superset. */
function blocks(entries: LoggedExercise[]) {
  const out: { superset?: string; idx: number[] }[] = [];
  entries.forEach((e, i) => {
    const prev = out[out.length - 1];
    if (e.superset && prev?.superset === e.superset) prev.idx.push(i);
    else out.push({ superset: e.superset, idx: [i] });
  });
  return out;
}

export function Workout({ sessionId, onMinimize }: { sessionId: string; onMinimize: () => void }) {
  const state = useStore((s) => s);
  const session = state.sessions.find((s) => s.id === sessionId);
  const [rest, setRest] = useState<{ end: number; total: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [open, setOpen] = useState(0);
  const [adding, setAdding] = useState(false);
  const [supersetFor, setSupersetFor] = useState<number | null>(null);

  useEffect(() => {
    if (rest) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [rest]);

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
      // In a superset, go straight to the next exercise; rest once the round is done.
      const members = entry.superset ? session.entries.flatMap((e, j) => (e.superset === entry.superset ? [j] : [])) : [i];
      const doneAfter = (j: number) => session.entries[j].sets.every((st, m) => (j === i && m === k ? true : st.done));
      const nextInRound = entry.superset ? members.slice(members.indexOf(i) + 1).find((j) => !doneAfter(j)) : undefined;
      setNow(Date.now());
      if (nextInRound !== undefined) {
        setRest(null);
        setOpen(nextInRound);
      } else {
        const restSec = Math.max(...members.map((j) => session.entries[j].restSec));
        if (!session.backdated) setRest({ end: Date.now() + restSec * 1000, total: restSec });
        const firstOpen = members.find((j) => !doneAfter(j));
        const after = members[members.length - 1] + 1;
        if (firstOpen !== undefined) setOpen(firstOpen);
        else if (after < session.entries.length) setOpen(after);
      }
    }
  };

  const finish = () => {
    if (!session.entries.some((e) => e.sets.some((x) => x.done))) {
      alert('Tick the sets you did first (the ✓ button on each row). Only ticked sets are saved.');
      return;
    }
    const tplIndex = state.templates.findIndex((t) => t.id === session.templateId);
    // A backdated workout only moves the rotation on if it's the most recent one.
    const isLatest = !state.sessions.some((s) => s.finished && s.id !== session.id && s.date > session.date);
    setState((st) => ({
      ...st,
      activeSessionId: undefined,
      programStart: st.programStart && st.programStart < session.date ? st.programStart : session.date,
      nextTemplate: tplIndex >= 0 && isLatest ? (tplIndex + 1) % st.templates.length : st.nextTemplate,
      sessions: st.sessions
        .map((s) => (s.id === session.id ? { ...s, finished: true, endedAt: session.backdated ? undefined : new Date().toISOString() } : s))
        .sort((a, b) => a.date.localeCompare(b.date)),
    }));
    window.dispatchEvent(new CustomEvent('mpt:summary', { detail: session.id }));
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
  const elapsed = Math.max(0, Math.floor((now - new Date(session.date).getTime()) / 1000));
  const elapsedStr = elapsed >= 3600 ? `${Math.floor(elapsed / 3600)}:${String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}` : `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
  const sessionPrs = session.entries.reduce((a, e) => a + prSets(previous, session.id, e).filter(Boolean).length, 0);


  /** Take entry i out of its superset and place it straight after the group. */
  const unlink = (i: number) => {
    const gid = session.entries[i].superset;
    const arr = [...session.entries];
    const [moving] = arr.splice(i, 1);
    let last = -1;
    arr.forEach((e, j) => { if (e.superset === gid) last = j; });
    arr.splice(last + 1, 0, { ...moving, superset: undefined });
    updateSession(session.id, (s) => ({ ...s, entries: tidySupersets(arr) }));
    setOpen(last + 1);
  };

  const supersetWith = (pick: { from: number } | { fresh: LoggedExercise }) => {
    if (supersetFor === null) return;
    const r = addToSuperset(session.entries, supersetFor, pick);
    updateSession(session.id, (s) => ({ ...s, entries: r.entries }));
    setOpen(r.anchorIndex);
    setSupersetFor(null);
  };

  const renderEntry = (i: number, member: number) => {
        const entry = session.entries[i];
        const ex = EXERCISE_BY_ID[entry.exerciseId];
        const target = progressionTarget(previous, entry.exerciseId, entry.repMin, entry.repMax);
        const complete = entry.sets.every((s) => s.done);
        const swapped = entry.exerciseId !== entry.plannedId;
        const isOpen = open === i;
        const prs = prSets(previous, session.id, entry);
        const bw = !!ex && ex.equipment.length === 0 || entry.exerciseId === 'pull_up';
        const assisted = entry.exerciseId === 'assisted_pull_up' || entry.exerciseId === 'assisted_dip';
        const g = gainVsLast(previous, entry);
        return (
          <div key={i} className={`card exercise ${complete ? 'complete' : ''}`}>
            <button className="exercise-head" onClick={() => setOpen(isOpen ? -1 : i)}>
              <span className="ex-index">{complete ? <Icon name="check" size={16} /> : member >= 0 ? String.fromCharCode(65 + member) : i + 1}</span>
              <div className="grow">
                <h3>{ex?.name ?? entry.exerciseId}</h3>
                <p className="muted small" style={{ margin: 0 }}>
                  {entry.sets.length} × {entry.repMin}–{entry.repMax} · rest {fmtRest(entry.restSec)}
                  {swapped && ` · swapped for ${EXERCISE_BY_ID[entry.plannedId]?.name}`}
                </p>
                {(g || prs.some(Boolean)) && (
                  <div className="row" style={{ marginTop: 6, gap: 6 }}>
                    {prs.some(Boolean) && <span className="pill gold" style={{ marginLeft: 0 }}><Icon name="trophy" size={12} />PR</span>}
                    {g && <span className={`gain ${g.flat ? 'flat' : ''}`}>{g.text}</span>}
                  </div>
                )}
              </div>
              <span className="chev" style={{ transform: isOpen ? 'rotate(90deg)' : undefined }}><Icon name="chevron" size={18} /></span>
            </button>

            {isOpen && (
              <>
                <ExerciseDemo id={entry.exerciseId} name={ex?.name ?? entry.exerciseId} />
                <p className={`hint ${target.kind}`}>{target.message}</p>
                {ex?.cue && <p className="muted small">{ex.cue}</p>}
                {bw && <p className="tiny muted">Bodyweight exercise: leave kg empty for normal reps, or enter the extra weight if you use a belt or vest.</p>}
                {assisted && <p className="tiny muted">Enter the assistance weight shown on the machine. Lower = harder, so aim to bring it down over time.</p>}
                <div className="sets">
                  <div className="set-row head small muted"><span>Set</span><span>{bw ? '+kg' : assisted ? 'Assist kg' : 'kg'}</span><span>Reps</span><span /></div>
                  {entry.sets.map((st, k) => (
                    <div key={k} className={`set-row ${st.done ? 'done' : ''}`}>
                      <span className={`set-no ${prs[k] ? 'pr' : ''}`}>{prs[k] ? <Icon name="trophy" size={16} title="Personal record" /> : k + 1}</span>
                      <WeightInput
                        value={st.weight}
                        placeholder={bw ? 'BW' : '0'}
                        onChange={(w) => setEntry(i, (en) => ({ ...en, sets: en.sets.map((x, j) => (j >= k && !x.done ? { ...x, weight: w } : x)) }))}
                      />
                      <div className="stepper">
                        <button onClick={() => setEntry(i, (en) => ({ ...en, sets: en.sets.map((x, j) => (j === k ? { ...x, reps: Math.max(0, x.reps - 1) } : x)) }))}>−</button>
                        <span>{st.reps}</span>
                        <button onClick={() => setEntry(i, (en) => ({ ...en, sets: en.sets.map((x, j) => (j === k ? { ...x, reps: x.reps + 1 } : x)) }))}>+</button>
                      </div>
                      <button className={`check ${st.done ? 'on' : ''}`} onClick={() => toggleSet(i, k)} aria-label="Mark set done"><Icon name="check" size={20} /></button>
                    </div>
                  ))}
                </div>
                <div className="row">
                  <button className="ghost" onClick={() => setEntry(i, (e) => ({ ...e, sets: [...e.sets, { ...e.sets[e.sets.length - 1], done: false }] }))}>+ Set</button>
                  <button className="ghost" onClick={() => setSwapFor(i)}><Icon name="swap" size={16} />Alternative</button>
                  <button className="ghost" onClick={() => openExercise(entry.exerciseId)}><Icon name="chart" size={16} />History</button>
                  <button className="ghost" onClick={() => setSupersetFor(i)}><Icon name="link" size={16} />{entry.superset ? 'Add to superset' : 'Superset'}</button>
                  {entry.superset && <button className="ghost" onClick={() => unlink(i)}><Icon name="unlink" size={16} />Take out of superset</button>}
                  <button className="ghost danger" onClick={() => confirm(`Remove ${ex?.name ?? 'this exercise'} from this workout?`) && updateSession(session.id, (s) => ({ ...s, entries: tidySupersets(s.entries.filter((_, j) => j !== i)) }))}><Icon name="trash" size={16} />Remove</button>
                </div>
              </>
            )}
          </div>
        );
  };

  return (
    <div className="screen workout">
      <header className="workout-head">
        <button className="ghost icon-btn" aria-label="Back" onClick={onMinimize}><Icon name="back" /></button>
        <div>
          <div className="row between">
            <h2>{session.templateName}</h2>
            {session.backdated
              ? <span className="timer">{new Date(session.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              : <span className="timer"><Icon name="clock" size={14} />{elapsedStr}</span>}
          </div>
          <div className="progress"><div style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }} /></div>
        </div>
        <span className="muted small num">{doneSets}/{totalSets}</span>
      </header>

      {blocks(session.entries).map((block) => {
        const cards = block.idx.map((i) => renderEntry(i, block.superset ? block.idx.indexOf(i) : -1));
        if (!block.superset) return cards[0];
        return (
          <div key={block.superset} className="superset">
            <div className="superset-head">
              <Icon name="link" size={16} /><b>Superset</b>
              <span className="tiny muted grow">Do one set of each back to back, then rest</span>
            </div>
            {cards}
          </div>
        );
      })}

      {session.entries.length === 0 && <div className="card empty"><Icon name="dumbbell" size={28} /><p className="muted small">Add the exercises you're doing. Each starts with 3 sets. Use + Set for more; sets you don't tick aren't saved.</p></div>}
      <button className={session.entries.length ? 'ghost' : 'primary big'} onClick={() => setAdding(true)}><Icon name="plus" size={16} />Add exercise</button>
      {session.backdated && <p className="tiny muted">Logging a past workout: enter the weight and reps for each set you did and tick it. Unticked sets aren't saved.</p>}

      {sessionPrs > 0 && <div className="pr-toast"><Icon name="trophy" size={18} />{sessionPrs} personal record{sessionPrs === 1 ? '' : 's'} this workout</div>}
      <div className="row end">
        <button className="ghost danger" onClick={discard}>Discard</button>
        <button className="primary big" onClick={finish}>{session.backdated ? 'Save workout' : 'Finish workout'}</button>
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

      {adding && (
        <ExercisePicker
          onClose={() => setAdding(false)}
          onPick={(id) => {
            updateSession(session.id, (s) => ({ ...s, entries: [...s.entries, buildEntry(previous, id, id, { sets: 3, repMin: 8, repMax: 12, restSec: 90 })] }));
            setOpen(session.entries.length);
            setAdding(false);
          }}
        />
      )}

      {supersetFor !== null && (() => {
        const anchor = session.entries[supersetFor];
        const name = EXERCISE_BY_ID[anchor.exerciseId]?.name ?? anchor.exerciseId;
        const others = session.entries
          .map((e, index) => ({ e, index }))
          .filter(({ e, index }) => index !== supersetFor && (!anchor.superset || e.superset !== anchor.superset))
          .map(({ e, index }) => ({
            index,
            name: EXERCISE_BY_ID[e.exerciseId]?.name ?? e.exerciseId,
            detail: `${e.sets.filter((x) => x.done).length}/${e.sets.length} sets${e.superset ? ' · in another superset' : ''} · moves here`,
          }));
        return (
          <ExercisePicker
            title={`Superset with ${name}`}
            note="Pick one already in this workout to move it here, or add a new one. You'll alternate sets and rest after each round."
            inWorkout={others}
            onPickExisting={(from) => supersetWith({ from })}
            onPick={(id) => supersetWith({ fresh: buildEntry(previous, id, id, { sets: anchor.sets.length, repMin: 8, repMax: 12, restSec: anchor.restSec }) })}
            onClose={() => setSupersetFor(null)}
          />
        );
      })()}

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

/**
 * Weight box that keeps what you type as text, so typing "60" into a 0 shows "60" (not "060").
 * 0 shows as empty with a placeholder; the whole value is selected on focus for quick overwrite.
 */
function WeightInput({ value, onChange, placeholder }: { value: number; onChange: (v: number) => void; placeholder: string }) {
  const [text, setText] = useState(value ? String(value) : '');
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(value ? String(value) : ''); }, [value, focused]);
  return (
    <input
      type="text" inputMode="decimal" value={text} placeholder={placeholder}
      onFocus={(e) => { setFocused(true); e.target.select(); }}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.').replace(/[^0-9.]/g, '');
        setText(t);
        const n = parseFloat(t);
        onChange(Number.isFinite(n) ? n : 0);
      }}
    />
  );
}

/** For each set: is it done and better than anything before (by est. 1RM or weight)? First-ever session isn't a PR. */
function prSets(previous: Session[], sessionId: string, entry: LoggedExercise): boolean[] {
  // Assisted machines: lower is better, so "heavier" isn't a record.
  if (entry.exerciseId.startsWith('assisted_')) return entry.sets.map(() => false);
  const b = bests(previous, entry.exerciseId, sessionId);
  if (!b.e1rm) return entry.sets.map(() => false);
  let e = b.e1rm, w = b.weight;
  return entry.sets.map((s) => {
    if (!s.done || s.reps < 1) return false;
    const est = score(s.weight, s.reps);
    const pr = est > e + 0.01 || s.weight > w;
    e = Math.max(e, est); w = Math.max(w, s.weight);
    return pr;
  });
}

/** "+2 reps since last time" / "+2.5 kg since last time", comparing completed sets with the same sets last session. */
function gainVsLast(previous: Session[], entry: LoggedExercise) {
  const done = entry.sets.filter((s) => s.done);
  if (!done.length) return null;
  const last = lastPerformance(previous, entry.exerciseId);
  if (!last) return null;
  const prevSets = last.entry.sets.filter((s) => s.done);
  const topNow = Math.max(...done.map((s) => s.weight));
  const topPrev = Math.max(...prevSets.map((s) => s.weight));
  if (topNow !== topPrev) {
    const d = Math.round((topNow - topPrev) * 10) / 10;
    return { text: `${d > 0 ? '+' : ''}${d} kg since last time`, flat: d < 0 };
  }
  const n = Math.min(done.length, prevSets.length);
  const reps = done.slice(0, n).reduce((a, s) => a + s.reps, 0) - prevSets.slice(0, n).reduce((a, s) => a + s.reps, 0);
  if (reps === 0) return { text: 'Matched last time', flat: true };
  return { text: `${reps > 0 ? '+' : ''}${reps} rep${Math.abs(reps) === 1 ? '' : 's'} since last time`, flat: reps < 0 };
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

export function WorkoutSummary({ id, onClose }: { id: string; onClose: () => void }) {
  const sessions = useStore((s) => s.sessions);
  const session = sessions.find((s) => s.id === id);
  if (!session) return null;
  const previous = sessions.filter((s) => s.id !== id);
  const sets = session.entries.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);
  const volume = session.entries.reduce((a, e) => a + e.sets.filter((x) => x.done).reduce((b, x) => b + x.weight * x.reps, 0), 0);
  const mins = session.endedAt ? Math.round((new Date(session.endedAt).getTime() - new Date(session.date).getTime()) / 60000) : undefined;
  const rows = session.entries.map((e) => ({ e, prs: prSets(previous, id, e).filter(Boolean).length, g: gainVsLast(previous, e) })).filter((r) => r.e.sets.some((x) => x.done));
  const prCount = rows.reduce((a, r) => a + r.prs, 0);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="summary-hero">
          <span className="avatar gold" style={{ margin: '0 auto 8px', width: 56, height: 56, borderRadius: 18 }}><Icon name={prCount ? 'trophy' : 'check'} size={28} /></span>
          <h2>Workout complete</h2>
          <p className="muted">{session.templateName}</p>
        </div>
        <div className="stats">
          <div className="stat"><span className="lbl">Duration</span><span className="num">{mins ?? '–'}<small> min</small></span></div>
          <div className="stat"><span className="lbl">Sets</span><span className="num">{sets}</span></div>
          <div className="stat"><span className="lbl">Volume</span><span className="num">{volume >= 1000 ? `${Math.round(volume / 100) / 10}k` : Math.round(volume)}<small> kg</small></span></div>
        </div>
        {prCount > 0 && <div className="pr-toast"><Icon name="trophy" size={18} />{prCount} new personal record{prCount === 1 ? '' : 's'}!</div>}
        <div className="card list">
          {rows.map(({ e, prs, g }, i) => (
            <div key={i} className="list-row">
              <div className="grow">
                <p className="small"><b>{EXERCISE_BY_ID[e.exerciseId]?.name}</b>{prs > 0 && <Icon name="trophy" size={13} className="gold-ico" />}</p>
                <p className="tiny muted">{e.sets.filter((x) => x.done).map((x) => `${x.weight}×${x.reps}`).join('  ·  ')}</p>
              </div>
              {g && <span className={`gain ${g.flat ? 'flat' : ''}`}>{g.text.replace(' since last time', '')}</span>}
            </div>
          ))}
        </div>
        <button className="primary big" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
