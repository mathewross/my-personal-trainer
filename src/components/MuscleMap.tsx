import { useState } from 'react';
import { MUSCLES, MUSCLE_BY_ID, ZONES, ZONE_LABEL, zoneFor, type MuscleId, type Zone } from '../data/muscles';

type Shape = { m: MuscleId | null; d?: string; e?: [number, number, number, number, number?]; mirror?: boolean };

// Hand-drawn simplified anatomy on a 100 × 192 canvas per view. Left-side shapes are mirrored.
const HEAD: Shape[] = [
  { m: null, e: [50, 13, 8.5, 9.5] },
  { m: null, d: 'M45.5,21 h9 v6 h-9z' },
];
const FRONT: Shape[] = [
  ...HEAD,
  { m: 'traps', d: 'M45.5,24 C44,27.5 40.5,29.5 35.5,30.5 L45,31.5 Z', mirror: true },
  { m: 'side_delts', e: [26.2, 37.5, 4, 7, 14], mirror: true },
  { m: 'front_delts', e: [31.5, 36, 4.6, 6.2, 28], mirror: true },
  { m: 'chest', d: 'M49.3,33 V48.5 C43,51 37,49.5 35,45 C33.8,41.5 35,36.5 38.3,34 C42,32.3 46,32.3 49.3,33 Z', mirror: true },
  { m: 'biceps', e: [25, 52.5, 4.1, 8.6, 8], mirror: true },
  { m: 'forearms', e: [22.4, 72, 3.7, 10, 11], mirror: true },
  { m: null, e: [20.2, 87.8, 2.9, 4.3, 12], mirror: true },
  { m: 'abs', d: 'M43.2,51 h13.6 a1.8,1.8 0 0 1 1.8,1.8 V83 c0,4 -4,7 -8.6,7.5 c-4.6,-0.5 -8.6,-3.5 -8.6,-7.5 V52.8 a1.8,1.8 0 0 1 1.8,-1.8z' },
  { m: 'abs', d: 'M41.5,52 L36.5,50.5 C35.5,60 36,73 39.5,85.5 L41.5,87 Z', mirror: true },
  { m: null, d: 'M41.6,88.5 C44,92 47,93.5 50,94 C53,93.5 56,92 58.4,88.5 L57.5,95.5 C55,98 52.5,99.5 50,100 C47.5,99.5 45,98 42.5,95.5 Z' },
  { m: 'quads', d: 'M48.6,97 C47.5,94.5 41.5,93.5 38.6,96.5 C36,104 35.6,120 38,136 C40,140 45,140.5 47.2,136.5 C49.2,124 49.6,109 48.6,97 Z', mirror: true },
  { m: null, e: [42.6, 143.2, 3.6, 3, 0], mirror: true },
  { m: 'calves', e: [41.6, 160.5, 3.9, 13, -3], mirror: true },
  { m: null, e: [41.3, 180.5, 3.6, 4, 0], mirror: true },
];
const BACK: Shape[] = [
  ...HEAD,
  { m: 'traps', d: 'M50,22 C47.5,26 42.5,29 35.5,31 C40,34.5 45.5,38 50,48 Z', mirror: true },
  { m: 'side_delts', e: [26.2, 37.5, 4, 7, 14], mirror: true },
  { m: 'rear_delts', e: [31.2, 35.8, 4.6, 5.8, -25], mirror: true },
  { m: 'upper_back', d: 'M48.6,47.5 C46,42 41.5,38.5 36.8,38.2 C35.6,41 35.8,44.5 37.4,47.2 C41,49.5 45.5,51.5 48.6,53 Z', mirror: true },
  { m: 'lats', d: 'M48.6,55 C44.5,53 39.5,50.5 36,48.5 C34.8,55 36.2,63 40.2,70.5 C43,73.5 46.5,74.5 48.6,74.5 Z', mirror: true },
  { m: 'lower_back', d: 'M43.6,76 h12.8 a1.8,1.8 0 0 1 1.8,1.8 V86 a1.8,1.8 0 0 1 -1.8,1.8 H43.6 a1.8,1.8 0 0 1 -1.8,-1.8 V77.8 a1.8,1.8 0 0 1 1.8,-1.8z' },
  { m: 'triceps', e: [25, 52.5, 4.1, 8.6, 8], mirror: true },
  { m: 'forearms', e: [22.4, 72, 3.7, 10, 11], mirror: true },
  { m: null, e: [20.2, 87.8, 2.9, 4.3, 12], mirror: true },
  { m: 'glutes', d: 'M49.4,90 C45,88 39.5,89 37.8,94 C36.4,99.5 38.5,105.5 43.5,107.5 C46.5,108.3 49,106.8 49.4,104.5 Z', mirror: true },
  { m: 'hamstrings', d: 'M48.6,110 C45.5,109.3 40.5,109.5 38.6,112.5 C37.2,120 37.6,130 39.2,137 C41.2,140.3 45.3,140.5 47.2,137 C48.7,128 49.2,118.5 48.6,110 Z', mirror: true },
  { m: null, e: [42.6, 143.2, 3.6, 3, 0], mirror: true },
  { m: 'calves', e: [41.8, 157, 4.7, 11.5, -3], mirror: true },
  { m: null, e: [41.6, 173.5, 2.4, 5, 0], mirror: true },
  { m: null, e: [41.3, 182, 3.6, 3.5, 0], mirror: true },
];

const ABS_LINES = 'M50,52 V89 M43.5,60.5 H56.5 M43.5,69.5 H56.5 M43.8,78.5 H56.2';

function Figure({ shapes, sets, selected, onSelect, label, deco }: { deco?: string; shapes: Shape[]; sets: Record<MuscleId, number>; selected: MuscleId | null; onSelect: (m: MuscleId) => void; label: string }) {
  const draw = (s: Shape, key: string, mirror: boolean) => {
    const zone: Zone | 'body' = s.m ? zoneFor(sets[s.m]) : 'body';
    const cls = `mm ${zone} ${s.m && s.m === selected ? 'sel' : ''} ${s.m ? 'tap' : ''}`;
    const tf = mirror ? 'translate(100 0) scale(-1 1)' : undefined;
    const onClick = s.m ? () => onSelect(s.m!) : undefined;
    if (s.e) {
      const [cx, cy, rx, ry, rot = 0] = s.e;
      return (
        <g key={key} transform={tf}>
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${rot} ${cx} ${cy})`} className={cls} onClick={onClick} />
        </g>
      );
    }
    return <path key={key} d={s.d} transform={tf} className={cls} onClick={onClick} />;
  };
  return (
    <figure className="mm-fig">
      <svg viewBox="12 2 76 188" role="img" aria-label={label}>
        {shapes.flatMap((s, i) => (s.mirror ? [draw(s, `${i}l`, false), draw(s, `${i}r`, true)] : [draw(s, `${i}`, false)]))}
        {deco && <path d={deco} className="mm-deco" />}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

export function MuscleMap({ sets, targetFor, focus = [], sources }: {
  sets: Record<MuscleId, number>;
  targetFor: (m: MuscleId) => number;
  focus?: MuscleId[];
  /** Exercises that trained each muscle, for the detail line. */
  sources?: Partial<Record<MuscleId, string[]>>;
}) {
  const [sel, setSel] = useState<MuscleId | null>(null);
  const [list, setList] = useState(false);
  const m = sel ? MUSCLE_BY_ID[sel] : null;
  const v = sel ? sets[sel] : 0;
  const target = sel ? targetFor(sel) : ZONES.growth;
  const growthCount = MUSCLES.filter((x) => x.major && sets[x.id] >= ZONES.growth).length;
  const majors = MUSCLES.filter((x) => x.major).length;

  return (
    <div className="mm">
      <div className="mm-figs">
        <Figure shapes={FRONT} deco={ABS_LINES} sets={sets} selected={sel} onSelect={(x) => setSel(sel === x ? null : x)} label="Front" />
        <Figure shapes={BACK} sets={sets} selected={sel} onSelect={(x) => setSel(sel === x ? null : x)} label="Back" />
      </div>

      {m ? (
        <div className="mm-detail">
          <div className="row between">
            <b>{m.label}{focus.includes(m.id) && <span className="pill gold">focus</span>}</b>
            <span className={`pill zone-${zoneFor(v)}`}>{ZONE_LABEL[zoneFor(v)]}</span>
          </div>
          <div className="meter"><div style={{ width: `${Math.min(100, (v / ZONES.high) * 100)}%` }} /><i style={{ left: `${(target / ZONES.high) * 100}%` }} /></div>
          <p className="small">
            <b>{v}</b> of {target} weekly sets
            {v < target ? <> · <b>{Math.ceil((target - v) * 2) / 2}</b> more to reach {target === ZONES.growth ? 'the growth zone' : 'your focus target'}</> : v > ZONES.high ? ' · above 20, watch recovery' : ' · on target'}
          </p>
          {sources?.[m.id]?.length ? <p className="tiny muted">From: {sources[m.id]!.join(', ')}</p> : <p className="tiny muted">Not trained directly in the last 4 weeks.</p>}
        </div>
      ) : (
        <p className="small muted mm-hint">Tap a muscle for details. <b className="text">{growthCount} of {majors}</b> major muscles are in the growth zone.</p>
      )}

      <div className="legend scale">
        {(['low', 'maintain', 'growth', 'high'] as Zone[]).map((z) => <span key={z}><i className={`sw zone-${z}`} />{ZONE_LABEL[z]}</span>)}
      </div>

      <button className="link small" onClick={() => setList(!list)}>{list ? 'Hide' : 'Show'} all muscles as a list</button>
      {list && (
        <table className="mm-table">
          <tbody>
            {[...MUSCLES].sort((a, b) => sets[b.id] - sets[a.id]).map((x) => (
              <tr key={x.id} onClick={() => setSel(x.id)}>
                <td>{x.label}</td>
                <td className="bar-cell"><div className="meter thin"><div style={{ width: `${Math.min(100, (sets[x.id] / ZONES.high) * 100)}%` }} /><i style={{ left: `${(targetFor(x.id) / ZONES.high) * 100}%` }} /></div></td>
                <td className="num">{sets[x.id]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
