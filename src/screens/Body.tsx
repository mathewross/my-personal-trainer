import { useEffect, useState } from 'react';
import { setState, uid, useStore } from '../store';
import { compress, deletePhoto, getPhoto, putPhoto } from '../lib/photos';
import { fmtDate } from '../lib/coach';
import type { CheckIn } from '../types';
import { Spark, TrendChart } from '../components/charts';
import { weightTrend } from '../lib/insights';
import { allWeights, rollingAverage, todaysWeight, weeklyAverages } from '../lib/weight';
import { logWeight } from '../store';
import { Icon } from '../components/Icon';

type Pose = 'front' | 'side' | 'back';
const POSES: Pose[] = ['front', 'side', 'back'];

export function Photo({ id, className }: { id: string; className?: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let u: string | undefined;
    getPhoto(id).then((b) => {
      if (b) { u = URL.createObjectURL(b); setUrl(u); }
    });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return url ? <img src={url} className={className} alt="" /> : <div className={`${className} photo-missing`} />;
}

export function Body({ onCheckIn }: { onCheckIn: () => void }) {
  const state = useStore((s) => s);
  const checkIns = state.checkIns;
  const withPhotos = checkIns.filter((c) => c.photos.length);
  const [a, setA] = useState(0);
  const [pose, setPose] = useState<Pose>('front');
  const weights = allWeights(state);
  const avg = rollingAverage(weights);
  const weeks = weeklyAverages(weights);
  const waists = checkIns.filter((c) => c.waistCm).map((c) => ({ date: c.date, cm: c.waistCm! }));
  const wellbeing = checkIns.filter((c) => c.sleep || c.energy);
  const trend = weightTrend(state, Date.now());
  const first = withPhotos[a];
  const last = withPhotos[withPhotos.length - 1];

  return (
    <>
      <button className="primary big" onClick={onCheckIn}>+ New check-in</button>

      <WeighInCard />

      <div className="card">
        <div className="card-head">
          <h3>Body weight</h3>
          {trend && <span className="pill">{trend.perWeekKg >= 0 ? '+' : ''}{trend.perWeekKg.toFixed(2)} kg/week</span>}
        </div>
        {weights.length >= 2 ? (
          <>
            <TrendChart
              ariaLabel="Body weight: daily readings and 7-day average"
              hideLineDots
              points={avg.map((x, i) => ({ t: new Date(x.date).getTime(), v: Math.round(x.kg * 100) / 100, note: `Weighed ${weights[i].kg} kg · avg of ${x.n}` }))}
              dots={weights.map((x) => ({ t: new Date(x.date).getTime(), v: x.kg }))}
              format={(v) => `${Math.round(v * 10) / 10} kg avg`}
              axisFormat={(v) => String(Math.round(v * 10) / 10)}
            />
            <div className="legend" style={{ marginTop: 6 }}>
              <span><i className="sw lift" style={{ height: 3, borderRadius: 2 }} />7-day average</span>
              <span><i className="sw" style={{ background: 'var(--muted)', borderRadius: '50%', opacity: 0.6 }} />Daily weigh-in</span>
            </div>
            <p className="tiny muted">Daily weight swings 1–2 kg with water, salt and food. The 7-day average smooths that out, so judge progress by the line, not single days.</p>
          </>
        ) : (
          <p className="muted small">Weigh yourself each morning (after the toilet, before eating or drinking) and log it above. After a few days you'll see a smoothed trend line.</p>
        )}
      </div>

      {weeks.length >= 1 && (
        <div className="card">
          <div className="card-head"><h3>Weekly averages</h3><span className="tiny muted">Mon–Sun</span></div>
          <div className="list">
            {[...weeks].reverse().slice(0, 8).map((w) => (
              <div key={w.start.getTime()} className="list-row">
                <div className="grow">
                  <p><b>Week of {w.start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</b></p>
                  <p className="tiny muted">{w.n} weigh-in{w.n === 1 ? '' : 's'}{w.n < 3 ? ' · add more for a reliable average' : ''}</p>
                </div>
                <div className="right">
                  <b className="num">{w.avg.toFixed(1)} kg</b>
                  {w.change !== undefined && <p className={`tiny num ${Math.abs(w.change) < 0.05 ? 'muted' : ''}`} style={{ margin: 0 }}>{w.change >= 0 ? '+' : '−'}{Math.abs(w.change).toFixed(2)} kg ({w.change >= 0 ? '+' : '−'}{Math.abs((w.change / (w.avg - w.change)) * 100).toFixed(1)}%)</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {waists.length >= 2 && (
        <div className="card">
          <h3>Waist</h3>
          <TrendChart ariaLabel="Waist over time" color="var(--run)" points={waists.map((x) => ({ t: new Date(x.date).getTime(), v: x.cm }))} format={(v) => `${Math.round(v * 10) / 10} cm`} axisFormat={(v) => String(Math.round(v))} />
        </div>
      )}

      {wellbeing.length >= 2 && (
        <div className="card">
          <h3>How you've felt</h3>
          <p className="tiny muted">From your check-ins, 1–5.</p>
          <table className="mm-table">
            <tbody>
              {(['sleep', 'energy', 'stress', 'soreness'] as const).map((k) => {
                const vals = wellbeing.map((c) => c[k] ?? 0).filter(Boolean);
                return (
                  <tr key={k}>
                    <td style={{ textTransform: 'capitalize' }}>{k}</td>
                    <td className="bar-cell"><Spark values={vals} width={120} color={k === 'stress' || k === 'soreness' ? 'var(--muted)' : 'var(--accent)'} /></td>
                    <td className="num">{vals[vals.length - 1]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {withPhotos.length >= 1 && (
        <div className="card">
          <h3>Compare photos</h3>
          <div className="chips">
            {POSES.map((p) => <button key={p} className={`chip ${pose === p ? 'on' : ''}`} onClick={() => setPose(p)}>{p}</button>)}
          </div>
          <div className="compare">
            {[first, last].map((c, i) => {
              const ph = c?.photos.find((x) => x.pose === pose);
              return (
                <figure key={i}>
                  {ph ? <Photo id={ph.id} className="compare-img" /> : <div className="compare-img photo-missing">no {pose} photo</div>}
                  <figcaption className="small muted">{c ? fmtDate(c.date) : ''}</figcaption>
                </figure>
              );
            })}
          </div>
          {withPhotos.length > 2 && (
            <label>Compare from
              <select value={a} onChange={(e) => setA(Number(e.target.value))}>
                {withPhotos.slice(0, -1).map((c, i) => <option key={c.id} value={i}>{fmtDate(c.date)}</option>)}
              </select>
            </label>
          )}
        </div>
      )}

      <h3 className="section">Check-ins</h3>
      {checkIns.length === 0 && <p className="muted small">No check-ins yet. Aim for one every 2 weeks.</p>}
      {[...checkIns].reverse().map((c) => (
        <details key={c.id} className="card">
          <summary className="row between">
            <span><b>{fmtDate(c.date)}</b>{c.weightKg ? ` · ${c.weightKg} kg` : ''}</span>
            <span className="muted small">{c.photos.length} photo{c.photos.length === 1 ? '' : 's'}</span>
          </summary>
          <p className="small">
            {c.waistCm ? `Waist ${c.waistCm} cm · ` : ''}
            {c.sleep ? `Sleep ${c.sleep}/5 · ` : ''}{c.energy ? `Energy ${c.energy}/5 · ` : ''}{c.stress ? `Stress ${c.stress}/5 · ` : ''}{c.soreness ? `Soreness ${c.soreness}/5` : ''}
          </p>
          {c.notes && <p className="small">{c.notes}</p>}
          <div className="thumbs">{c.photos.map((p) => <Photo key={p.id} id={p.id} className="thumb" />)}</div>
          <button className="ghost danger small-btn" onClick={async () => {
            if (!confirm('Delete this check-in and its photos?')) return;
            await Promise.all(c.photos.map((p) => deletePhoto(p.id)));
            setState((s) => ({ ...s, checkIns: s.checkIns.filter((x) => x.id !== c.id) }));
          }}>Delete</button>
        </details>
      ))}
    </>
  );
}

const SCALES: { key: 'sleep' | 'energy' | 'stress' | 'soreness'; label: string; lo: string; hi: string }[] = [
  { key: 'sleep', label: 'Sleep (last 2 weeks)', lo: 'poor', hi: 'great' },
  { key: 'energy', label: 'Energy', lo: 'drained', hi: 'great' },
  { key: 'stress', label: 'Stress', lo: 'calm', hi: 'very high' },
  { key: 'soreness', label: 'Soreness / niggles', lo: 'none', hi: 'a lot' },
];

export function CheckInForm({ onClose }: { onClose: () => void }) {
  const lastWeight = useStore((s) => [...s.checkIns].reverse().find((c) => c.weightKg)?.weightKg ?? s.profile.weightKg);
  const [c, setC] = useState<Omit<CheckIn, 'id' | 'date' | 'photos'>>({ sleep: 3, energy: 3, stress: 3, soreness: 2 });
  const [weight, setWeight] = useState(lastWeight ? String(lastWeight) : '');
  const [waist, setWaist] = useState('');
  const [files, setFiles] = useState<Partial<Record<Pose, File>>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const photos: CheckIn['photos'] = [];
      for (const pose of POSES) {
        const f = files[pose];
        if (!f) continue;
        const id = uid();
        await putPhoto(id, await compress(f));
        photos.push({ pose, id });
      }
      const entry: CheckIn = {
        ...c,
        id: uid(),
        date: new Date().toISOString(),
        weightKg: Number(weight) || undefined,
        waistCm: Number(waist) || undefined,
        photos,
      };
      setState((s) => ({
        ...s,
        checkIns: [...s.checkIns, entry],
        weighIns: entry.weightKg ? [...(s.weighIns ?? []).filter((w) => new Date(w.date).toDateString() !== new Date().toDateString()), { date: entry.date, kg: entry.weightKg }] : s.weighIns,
        profile: entry.weightKg ? { ...s.profile, weightKg: entry.weightKg } : s.profile,
      }));
      onClose();
    } catch (e) {
      alert('Could not save: ' + (e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Check-in</h3>
        <div className="row">
          <label>Weight (kg)<input type="number" inputMode="decimal" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} /></label>
          <label>Waist (cm, optional)<input type="number" inputMode="decimal" step="0.5" value={waist} onChange={(e) => setWaist(e.target.value)} /></label>
        </div>
        {SCALES.map((s) => (
          <label key={s.key}>{s.label}: <b>{c[s.key]}/5</b>
            <input type="range" min={1} max={5} value={c[s.key] ?? 3} onChange={(e) => setC({ ...c, [s.key]: Number(e.target.value) })} />
            <span className="row between tiny"><span>{s.lo}</span><span>{s.hi}</span></span>
          </label>
        ))}
        <label>Anything else? (injuries, busy weeks, how training feels)
          <textarea rows={3} value={c.notes ?? ''} onChange={(e) => setC({ ...c, notes: e.target.value })} />
        </label>
        <p className="eyebrow">Photos (optional)</p>
        <p className="muted small">Same spot, same lighting, same time of day each time makes comparisons much more useful. Photos stay on your phone unless you share them.</p>
        <div className="photo-picks">
          {POSES.map((pose) => (
            <label key={pose} className={`photo-pick ${files[pose] ? 'on' : ''}`}>
              {files[pose] ? <img src={URL.createObjectURL(files[pose]!)} alt="" /> : <span>+ {pose}</span>}
              <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && setFiles({ ...files, [pose]: e.target.files[0] })} />
            </label>
          ))}
        </div>
        <button className="primary big" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save check-in'}</button>
        <button className="ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}


/** Quick daily weigh-in. Shows today's reading once logged, with this week's average so far. */
export function WeighInCard() {
  const state = useStore((s) => s);
  const today = todaysWeight(state);
  const weeks = weeklyAverages(allWeights(state));
  const thisWeek = weeks[weeks.length - 1];
  const isThisWeek = thisWeek && Date.now() - thisWeek.start.getTime() < 7 * 86400000;
  const last = allWeights(state).slice(-1)[0];
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState('');
  const save = () => {
    const kg = parseFloat(val.replace(',', '.'));
    if (!(kg > 20 && kg < 400)) return;
    logWeight(Math.round(kg * 10) / 10);
    setEditing(false);
  };
  return (
    <div className="card">
      <div className="row between">
        <div className="row tight" style={{ gap: 10 }}>
          <span className="avatar"><Icon name="scale" size={18} /></span>
          <div>
            <p className="tiny muted" style={{ margin: 0 }}>Today's weight</p>
            {today && !editing ? <b className="num" style={{ fontSize: 20 }}>{today.kg} kg</b> : <p className="small" style={{ margin: 0 }}>Weigh in each morning</p>}
          </div>
        </div>
        {today && !editing ? (
          <button className="ghost small-btn" onClick={() => { setVal(String(today.kg)); setEditing(true); }}>Edit</button>
        ) : (
          <div className="row tight">
            <input style={{ width: 84, textAlign: 'center', fontWeight: 700 }} type="text" inputMode="decimal" placeholder={last ? String(last.kg) : 'kg'} value={val}
              onChange={(e) => setVal(e.target.value.replace(/[^0-9.,]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && save()} />
            <button className="primary small-btn" style={{ padding: '11px 14px' }} disabled={!val} onClick={save}>Save</button>
          </div>
        )}
      </div>
      {isThisWeek && (
        <p className="tiny muted" style={{ margin: '8px 0 0' }}>
          This week's average: <b className="text">{thisWeek.avg.toFixed(1)} kg</b> from {thisWeek.n} reading{thisWeek.n === 1 ? '' : 's'}
          {thisWeek.change !== undefined && <> · {thisWeek.change >= 0 ? '+' : '−'}{Math.abs(thisWeek.change).toFixed(2)} kg vs last week</>}
        </p>
      )}
    </div>
  );
}
