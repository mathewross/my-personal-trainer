import { useState } from 'react';
import { setState, uid, useStore } from '../store';
import { fmtDate, formatDuration, formatPace } from '../lib/coach';
import { dedupe, importFiles, type ImportResult } from '../lib/importers';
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
  const [importing, setImporting] = useState(false);
  const [shown, setShown] = useState(30);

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

      <div className="row">
        <button className="primary big" onClick={() => setOpen(true)}>+ Log a run</button>
        <button className="ghost big-ghost" onClick={() => setImporting(true)}>⇪ Import</button>
      </div>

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

      {[...runs].reverse().slice(0, shown).map((r) => (
        <div key={r.id} className="card run">
          <div>
            <h3>{r.distanceKm} km <span className={`tag ${r.type}`}>{r.type}</span>{r.source !== 'manual' && <span className="tiny muted"> · {r.source}</span>}</h3>
            <p className="muted small">{fmtDate(r.date)} · {formatDuration(r.durationSec)} · {formatPace(r.distanceKm, r.durationSec)}{r.avgHr ? ` · ♥ ${r.avgHr}` : ''}{r.effort ? ` · RPE ${r.effort}` : ''}</p>
            {r.notes && <p className="small">{r.notes}</p>}
          </div>
          <button className="ghost small-btn" onClick={() => confirm('Delete this run?') && setState((s) => ({ ...s, runs: s.runs.filter((x) => x.id !== r.id) }))}>✕</button>
        </div>
      ))}

      {runs.length > shown && <button className="ghost" onClick={() => setShown(shown + 50)}>Show more ({runs.length - shown} older)</button>}

      {open && <RunForm onClose={() => setOpen(false)} />}
      {importing && <ImportSheet onClose={() => setImporting(false)} />}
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

function ImportSheet({ onClose }: { onClose: () => void }) {
  const runs = useStore((s) => s.runs);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(ImportResult & { fresh: Run[] }) | null>(null);
  const [months, setMonths] = useState(12);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const r = await importFiles(Array.from(files));
      setResult({ ...r, fresh: dedupe(runs, r.runs) });
    } catch (e) {
      setResult({ runs: [], fresh: [], skippedNonRuns: 0, errors: [(e as Error).message] });
    }
    setBusy(false);
  };

  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  const toAdd = result?.fresh.filter((r) => months === 0 || new Date(r.date) >= cutoff) ?? [];

  const save = () => {
    setState((s) => ({ ...s, runs: [...s.runs, ...toAdd].sort((a, b) => a.date.localeCompare(b.date)) }));
    onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Import runs</h3>
        <details className="help">
          <summary>Where do I get the files?</summary>
          <p className="small"><b>Strava (history):</b> strava.com → Settings → My Account → Download or Delete Your Account → Request your archive. Strava emails you a .zip. Pick the whole zip, or just the <code>activities.csv</code> inside it.</p>
          <p className="small"><b>Garmin (history):</b> Garmin account → Data Management → Export Your Data. Pick the .zip it emails you.</p>
          <p className="small"><b>Single runs:</b> in Garmin Connect, open an activity → ⚙ → Export Original (.fit) or Export to GPX/TCX. Strava: activity → ⋯ → Export GPX.</p>
          <p className="small muted">Files are read on your phone. Nothing is uploaded anywhere.</p>
        </details>
        <label className="primary big file-pick">
          {busy ? 'Reading…' : 'Choose files (.zip, .csv, .fit, .gpx, .tcx)'}
          <input type="file" multiple hidden accept=".zip,.csv,.json,.fit,.gpx,.tcx,.gz" onChange={(e) => pick(e.target.files)} />
        </label>
        {result && (
          <div className="card">
            <p><b>{result.runs.length}</b> runs found{result.skippedNonRuns ? `, ${result.skippedNonRuns} non-run activities skipped` : ''}.</p>
            {result.runs.length > result.fresh.length && <p className="muted small">{result.runs.length - result.fresh.length} already in the app, so they're skipped.</p>}
            {result.fresh.length > 0 && (
              <label>How far back?
                <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                  <option value={3}>Last 3 months</option>
                  <option value={6}>Last 6 months</option>
                  <option value={12}>Last 12 months</option>
                  <option value={24}>Last 2 years</option>
                  <option value={0}>Everything</option>
                </select>
              </label>
            )}
            {result.errors.slice(0, 5).map((e, i) => <p key={i} className="small warn">{e}</p>)}
            <button className="primary big" disabled={!toAdd.length} onClick={save}>Add {toAdd.length} runs</button>
          </div>
        )}
        <button className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
