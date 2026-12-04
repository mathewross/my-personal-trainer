import { useState } from 'react';
import { setState, uid, useStore } from '../store';
import { fmtDate, formatDuration, formatPace } from '../lib/coach';
import { dedupe, importFiles, type ImportResult } from '../lib/importers';
import type { Run, RunType } from '../types';
import { monthlyTotals, pace, runRecords, startOfWeek, weeklySeries } from '../lib/stats';
import { BarChart, TrendChart } from '../components/charts';
import { Icon } from '../components/Icon';
import { syncIntervals } from '../lib/intervals';
import { ago } from './Me';

const TYPES: { id: RunType; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'long', label: 'Long' },
  { id: 'tempo', label: 'Tempo' },
  { id: 'intervals', label: 'Intervals' },
  { id: 'race', label: 'Race' },
];

const paceFmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

export function Runs({ startOpen }: { startOpen: boolean }) {
  const runs = useStore((s) => s.runs);
  const target = useStore((s) => s.coach.weeklyKm);
  const [open, setOpen] = useState(startOpen);
  const [importing, setImporting] = useState(false);
  const [shown, setShown] = useState(30);
  const [range, setRange] = useState<12 | 26 | 52>(12);
  const icu = useStore((s) => s.intervals);
  const [syncing, setSyncing] = useState(false);

  const weeks = weeklySeries(runs, (r) => r.date, (r) => r.distanceKm, range);
  const thisWeek = startOfWeek().getTime();
  const monthStart = new Date(Date.now() - 30 * 86400000);
  const month = runs.filter((r) => new Date(r.date) >= monthStart);
  const monthKm = month.reduce((a, r) => a + r.distanceKm, 0);
  const yearStart = new Date(new Date().getFullYear(), 0, 1);
  const yearKm = runs.filter((r) => new Date(r.date) >= yearStart).reduce((a, r) => a + r.distanceKm, 0);
  const cutoff = Date.now() - range * 7 * 86400000;
  const easy = runs.filter((r) => (r.type === 'easy' || r.type === 'long') && r.distanceKm >= 2 && new Date(r.date).getTime() >= cutoff);
  const hrRuns = runs.filter((r) => r.avgHr && new Date(r.date).getTime() >= cutoff);
  const rec = runRecords(runs);
  const months = monthlyTotals(runs);
  const list = [...runs].reverse().slice(0, shown);

  return (
    <div className="screen">
      <header className="hero">
        <h1>Runs</h1>
      </header>

      <div className="row">
        <button className="primary big" onClick={() => setOpen(true)}><Icon name="plus" />Log a run</button>
        <button className="ghost big-ghost" onClick={() => setImporting(true)}><Icon name="upload" size={18} />Import</button>
      </div>

      {icu?.apiKey ? (
        <div className="row between small muted" style={{ padding: '0 2px' }}>
          <span>Garmin sync: {ago(icu.lastSync)}{icu.lastResult?.startsWith('Sync failed') ? ' · failed' : ''}</span>
          <button className="link small" disabled={syncing} onClick={async () => { setSyncing(true); try { await syncIntervals(); } catch (e) { alert((e as Error).message); } setSyncing(false); }}>{syncing ? 'Syncing…' : 'Sync now'}</button>
        </div>
      ) : (
        <p className="tiny muted" style={{ margin: '0 2px' }}>Want Garmin runs to appear automatically? Connect Intervals.icu in ⚙ Settings.</p>
      )}

      {runs.length === 0 ? (
        <div className="card empty"><Icon name="route" size={32} /><p className="muted">No runs yet. Log one, or import your history from Strava or Garmin.</p></div>
      ) : (
        <>
          <div className="stats">
            <div className="stat"><span className="lbl">Last 30 days</span><span className="num">{monthKm.toFixed(1)}<small> km</small></span><span className="tiny muted">{month.length} run{month.length === 1 ? '' : 's'}</span></div>
            <div className="stat"><span className="lbl">This year</span><span className="num">{Math.round(yearKm)}<small> km</small></span></div>
            <div className="stat"><span className="lbl">Easy pace</span><span className="num">{easy.length ? paceFmt(easy.reduce((a, r) => a + r.durationSec, 0) / easy.reduce((a, r) => a + r.distanceKm, 0)) : '–'}<small>/km</small></span></div>
          </div>

          <div className="segment small">
            {([12, 26, 52] as const).map((n) => <button key={n} className={range === n ? 'on' : ''} onClick={() => setRange(n)}>{n === 12 ? '3 months' : n === 26 ? '6 months' : '1 year'}</button>)}
          </div>

          <div className="card">
            <div className="card-head"><h3>Weekly distance</h3><span className="tiny muted">km per week</span></div>
            <BarChart
              ariaLabel="Weekly running distance"
              color="var(--run)"
              bars={weeks.map((w) => ({ label: `${w.start.getDate()}/${w.start.getMonth() + 1}`, value: Math.round(w.value * 10) / 10, current: w.start.getTime() === thisWeek, tip: `Week of ${fmtDate(w.start.toISOString())} · ${w.count} run${w.count === 1 ? '' : 's'}` }))}
              format={(v) => String(Math.round(v * 10) / 10)}
              target={target}
              targetLabel={target ? `target ${target}` : undefined}
            />
          </div>

          <div className="card">
            <div className="card-head"><h3>Easy-run pace</h3><span className="tiny muted">min/km · up = faster</span></div>
            {easy.length >= 2 ? (
              <TrendChart
                ariaLabel="Easy run pace trend"
                color="var(--run)"
                invert
                points={easy.map((r) => ({ t: new Date(r.date).getTime(), v: pace(r), note: `${r.distanceKm} km${r.avgHr ? ` · ♥ ${r.avgHr}` : ''}` }))}
                format={(v) => `${paceFmt(v)} /km`}
                axisFormat={paceFmt}
              />
            ) : <p className="muted small">Log a few easy or long runs to see your pace trend. Getting faster at the same easy effort means your aerobic fitness is improving.</p>}
          </div>

          {hrRuns.length >= 3 && (
            <div className="card">
              <div className="card-head"><h3>Average heart rate</h3><span className="tiny muted">bpm per run</span></div>
              <TrendChart ariaLabel="Average heart rate per run" color="var(--run)" points={hrRuns.map((r) => ({ t: new Date(r.date).getTime(), v: r.avgHr!, note: `${r.distanceKm} km · ${formatPace(r.distanceKm, r.durationSec)}` }))} format={(v) => `${Math.round(v)} bpm`} axisFormat={(v) => String(Math.round(v))} />
              <p className="tiny muted">Lower heart rate at a similar pace over time is another sign of improving fitness.</p>
            </div>
          )}

          <div className="card">
            <h3>Records</h3>
            <div className="records" style={{ marginTop: 8 }}>
              <Record label="Longest run" run={rec.longest} value={rec.longest && `${rec.longest.distanceKm} km`} />
              <Record label="Fastest 5 km+" run={rec.fastest5} value={rec.fastest5 && `${paceFmt(pace(rec.fastest5))}/km`} />
              <Record label="Fastest 10 km+" run={rec.fastest10} value={rec.fastest10 && `${paceFmt(pace(rec.fastest10))}/km`} />
              <Record label="Total logged" value={`${Math.round(runs.reduce((a, r) => a + r.distanceKm, 0))} km`} sub={`${runs.length} runs`} />
            </div>
          </div>
        </>
      )}

      {list.map((r, i) => {
        const d = new Date(r.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const prev = list[i - 1];
        const newMonth = !prev || key !== `${new Date(prev.date).getFullYear()}-${String(new Date(prev.date).getMonth() + 1).padStart(2, '0')}`;
        const m = months[key];
        return (
          <div key={r.id} style={{ display: 'contents' }}>
            {newMonth && (
              <div className="month-head">
                <h3>{d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
                <span className="small muted">{m.count} runs · {m.km.toFixed(1)} km</span>
              </div>
            )}
            <div className="card run-card">
              <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                <span className="avatar run"><Icon name="route" size={18} /></span>
                <div>
                  <h3>{r.distanceKm} km <span className={`tag ${r.type}`}>{r.type}</span>{r.source !== 'manual' && <span className="tiny muted"> · {r.source === 'intervals' ? 'garmin' : r.source}</span>}</h3>
                  <p className="muted small">{fmtDate(r.date)} · {formatDuration(r.durationSec)} · {formatPace(r.distanceKm, r.durationSec)}{r.avgHr ? ` · ♥ ${r.avgHr}` : ''}{r.effort ? ` · RPE ${r.effort}` : ''}</p>
                  {r.notes && <p className="small">{r.notes}</p>}
                </div>
              </div>
              <button className="ghost icon-btn" aria-label="Delete run" onClick={() => confirm('Delete this run?') && setState((s) => ({ ...s, runs: s.runs.filter((x) => x.id !== r.id) }))}><Icon name="trash" size={16} /></button>
            </div>
          </div>
        );
      })}

      {runs.length > shown && <button className="ghost" onClick={() => setShown(shown + 50)}>Show more ({runs.length - shown} older)</button>}

      {open && <RunForm onClose={() => setOpen(false)} />}
      {importing && <ImportSheet onClose={() => setImporting(false)} />}
    </div>
  );
}

function Record({ label, value, run, sub }: { label: string; value?: string; run?: Run; sub?: string }) {
  return (
    <div className="record">
      <span className="tiny muted">{label}</span>
      <b>{value ?? '–'}</b>
      <span className="tiny muted">{sub ?? (run ? `${fmtDate(run.date)}${run.distanceKm ? ` · ${run.distanceKm} km` : ''}` : '')}</span>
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
