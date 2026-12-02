import { useState } from 'react';
import { setState, uid, useStore } from '../store';
import { fmtDate, formatDuration, formatPace } from '../lib/coach';
import type { Run, RunType } from '../types';

const TYPES: { id: RunType; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'long', label: 'Long' },
  { id: 'tempo', label: 'Tempo' },
  { id: 'intervals', label: 'Intervals' },
  { id: 'race', label: 'Race' },
];

export function Runs({ startOpen }: { startOpen: boolean }) {
  const runs = useStore((s) => s.runs);
  const [open, setOpen] = useState(startOpen);

  // Last 8 weeks of distance, Monday-based weeks.
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 7 * (7 - i));
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const km = runs
      .filter((r) => new Date(r.date) >= start && new Date(r.date) < end)
      .reduce((a, r) => a + r.distanceKm, 0);
    return { start, km };
  });
  const maxKm = Math.max(10, ...weeks.map((w) => w.km));

  return (
    <div className="screen">
      <header className="hero">
        <h1>Runs</h1>
      </header>

      <button className="primary big" onClick={() => setOpen(true)}>+ Log a run</button>
      <p className="muted small">Strava/Garmin import is coming in phase 2. Log manually for now.</p>

      <div className="card">
        <h3>Weekly distance</h3>
        <div className="bars">
          {weeks.map((w, i) => (
            <div key={i} className="bar-col">
              <span className="tiny">{w.km ? w.km.toFixed(0) : ''}</span>
              <div className="bar" style={{ height: `${(w.km / maxKm) * 100}%` }} />
              <span className="tiny muted">{w.start.getDate()}/{w.start.getMonth() + 1}</span>
            </div>
          ))}
        </div>
      </div>

      {[...runs].reverse().map((r) => (
        <div key={r.id} className="card run">
          <div>
            <h3>{r.distanceKm} km <span className={`tag ${r.type}`}>{r.type}</span></h3>
            <p className="muted small">{fmtDate(r.date)} · {formatDuration(r.durationSec)} · {formatPace(r.distanceKm, r.durationSec)}{r.effort ? ` · RPE ${r.effort}` : ''}</p>
            {r.notes && <p className="small">{r.notes}</p>}
          </div>
          <button className="ghost small-btn" onClick={() => confirm('Delete this run?') && setState((s) => ({ ...s, runs: s.runs.filter((x) => x.id !== r.id) }))}>✕</button>
        </div>
      ))}

      {open && <RunForm onClose={() => setOpen(false)} />}
    </div>
  );
}

function RunForm({ onClose }: { onClose: () => void }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [km, setKm] = useState('');
  const [h, setH] = useState('0');
  const [m, setM] = useState('');
  const [s, setS] = useState('0');
  const [type, setType] = useState<RunType>('easy');
  const [effort, setEffort] = useState(4);
  const [notes, setNotes] = useState('');

  const durationSec = Number(h) * 3600 + Number(m) * 60 + Number(s);
  const valid = Number(km) > 0 && durationSec > 0;

  const save = () => {
    const run: Run = {
      id: uid(),
      date: new Date(date + 'T12:00:00').toISOString(),
      distanceKm: Math.round(Number(km) * 100) / 100,
      durationSec,
      type,
      effort,
      notes: notes || undefined,
      source: 'manual',
    };
    setState((st) => ({ ...st, runs: [...st.runs, run].sort((a, b) => a.date.localeCompare(b.date)) }));
    onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Log a run</h3>
        <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Distance (km)<input type="number" inputMode="decimal" step="0.01" value={km} onChange={(e) => setKm(e.target.value)} autoFocus /></label>
        <label>Time
          <div className="row tight">
            <input type="number" inputMode="numeric" value={h} onChange={(e) => setH(e.target.value)} aria-label="hours" /><span>h</span>
            <input type="number" inputMode="numeric" value={m} onChange={(e) => setM(e.target.value)} aria-label="minutes" /><span>m</span>
            <input type="number" inputMode="numeric" value={s} onChange={(e) => setS(e.target.value)} aria-label="seconds" /><span>s</span>
          </div>
        </label>
        {valid && <p className="muted small">Pace {formatPace(Number(km), durationSec)}</p>}
        <div className="chips">
          {TYPES.map((t) => (
            <button key={t.id} className={`chip ${type === t.id ? 'on' : ''}`} onClick={() => setType(t.id)}>{t.label}</button>
          ))}
        </div>
        <label>How hard did it feel? <b>{effort}/10</b>
          <input type="range" min={1} max={10} value={effort} onChange={(e) => setEffort(Number(e.target.value))} />
        </label>
        <label>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" /></label>
        <button className="primary big" disabled={!valid} onClick={save}>Save run</button>
        <button className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
