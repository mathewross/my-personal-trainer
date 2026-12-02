import { useEffect, useState } from 'react';
import { setState, uid, useStore } from '../store';
import { compress, deletePhoto, getPhoto, putPhoto } from '../lib/photos';
import { fmtDate } from '../lib/coach';
import type { CheckIn } from '../types';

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
  const checkIns = useStore((s) => s.checkIns);
  const withPhotos = checkIns.filter((c) => c.photos.length);
  const [a, setA] = useState(0);
  const [pose, setPose] = useState<Pose>('front');
  const weights = checkIns.filter((c) => c.weightKg).map((c) => ({ date: c.date, w: c.weightKg! }));
  const first = withPhotos[a];
  const last = withPhotos[withPhotos.length - 1];

  return (
    <>
      <button className="primary big" onClick={onCheckIn}>+ New check-in</button>

      <div className="card">
        <h3>Body weight</h3>
        {weights.length >= 2 ? (
          <>
            <LineChart values={weights.map((x) => x.w)} />
            <p className="muted small">
              {weights[0].w} kg ({fmtDate(weights[0].date)}) → {weights[weights.length - 1].w} kg ({fmtDate(weights[weights.length - 1].date)})
            </p>
          </>
        ) : (
          <p className="muted small">Log your weight in a couple of check-ins to see the trend. Weigh in the same conditions each time, e.g. first thing in the morning.</p>
        )}
      </div>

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

export function LineChart({ values }: { values: number[] }) {
  const w = 300, h = 90, pad = 8;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [pad + (i * (w - 2 * pad)) / Math.max(1, values.length - 1), h - pad - ((v - min) / span) * (h - 2 * pad)]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="spark" role="img">
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill="var(--accent)" />)}
    </svg>
  );
}
