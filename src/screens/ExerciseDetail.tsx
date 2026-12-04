import { useState } from 'react';
import { useStore } from '../store';
import { EXERCISE_BY_ID, PATTERN_LABEL } from '../data/exercises';
import { MUSCLE_BY_ID, primaryMuscles, secondaryMuscles } from '../data/muscles';
import { exerciseHistory, PR_LABEL } from '../lib/stats';
import { fmtDate } from '../lib/coach';
import { TrendChart } from '../components/charts';
import { Icon } from '../components/Icon';
import { ExerciseDemo } from '../components/ExerciseDemo';

export const openExercise = (id: string) => window.dispatchEvent(new CustomEvent('mpt:exercise', { detail: id }));

type Metric = 'e1rm' | 'weight' | 'volume';
const kg = (v: number) => `${Math.round(v * 10) / 10} kg`;

export function ExerciseDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const sessions = useStore((s) => s.sessions);
  const [metric, setMetric] = useState<Metric>('e1rm');
  const ex = EXERCISE_BY_ID[id];
  const hist = exerciseHistory(sessions, id);
  const best = (f: (p: (typeof hist)[number]) => number) => hist.reduce<(typeof hist)[number] | undefined>((a, p) => (!a || f(p) > f(a) ? p : a), undefined);
  const bestE = best((p) => p.bestE1rm), bestW = best((p) => p.topWeight), bestV = best((p) => p.volume);
  const value = (p: (typeof hist)[number]) => (metric === 'e1rm' ? p.bestE1rm : metric === 'weight' ? p.topWeight : p.volume);
  const first = hist[0], last = hist[hist.length - 1];
  const bw = hist.length > 0 && hist.every((p) => p.topWeight === 0);
  const change = first && last && hist.length > 1 ? ((last.bestE1rm - first.bestE1rm) / first.bestE1rm) * 100 : undefined;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <div className="grow">
            <p className="eyebrow">{ex ? PATTERN_LABEL[ex.pattern] : ''}</p>
            <h2>{ex?.name ?? id}</h2>
          </div>
          <button className="ghost icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        <div className="muscle-chips">
          {primaryMuscles(id).map((m) => <span key={m} className="primary-m">{MUSCLE_BY_ID[m].label}</span>)}
          {secondaryMuscles(id).map((m) => <span key={m}>{MUSCLE_BY_ID[m].label}</span>)}
        </div>
        <ExerciseDemo id={id} name={ex?.name ?? id} />

        {hist.length === 0 ? (
          <p className="muted small" style={{ marginTop: 12 }}>No sets logged yet. Your trend and records appear after your first workout with this exercise.</p>
        ) : (
          <>
            <div className="stats" style={{ marginTop: 12 }}>
              <div className="stat"><span className="lbl">{bw ? 'Best reps' : 'Est. 1RM'}</span><span className="num">{Math.round(bestE!.bestE1rm)}<small>{bw ? '' : ' kg'}</small></span></div>
              <div className="stat"><span className="lbl">Heaviest</span><span className="num">{bestW!.topWeight}<small> kg</small></span></div>
              <div className="stat"><span className="lbl">Since start</span><span className={`num ${change && change > 0 ? 'delta up' : ''}`}>{change === undefined ? '–' : `${change > 0 ? '+' : ''}${Math.round(change)}%`}</span></div>
            </div>

            <div className="card">
              <div className="segment small">
                {(['e1rm', 'weight', 'volume'] as Metric[]).map((m) => <button key={m} className={metric === m ? 'on' : ''} onClick={() => setMetric(m)}>{m === 'e1rm' ? (bw ? 'Best reps' : 'Est. 1RM') : m === 'weight' ? 'Top weight' : 'Volume'}</button>)}
              </div>
              <div>
                <TrendChart
                  ariaLabel={`${ex?.name} ${metric} trend`}
                  points={hist.map((p) => ({ t: new Date(p.date).getTime(), v: value(p), mark: p.prs.includes(metric), note: `${p.topWeight} kg × ${p.topReps}${p.prs.includes(metric) ? ' · PR' : ''}` }))}
                  format={(v) => (bw && metric === 'e1rm' ? `${v} reps` : metric === 'volume' ? `${Math.round(v).toLocaleString()} kg` : kg(v))}
                  axisFormat={(v) => (metric === 'volume' && v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v * 10) / 10))}
                />
              </div>
              <div className="legend" style={{ marginTop: 6 }}><span><i className="sw gold" />Personal record</span></div>
              <p className="tiny muted">{metric === 'e1rm' ? 'Estimated 1-rep max from your best set each session (Epley formula). Rising = stronger, even if you added reps rather than weight.' : metric === 'weight' ? 'Heaviest weight lifted each session.' : 'Weight × reps across all completed sets.'}</p>
            </div>

            <h3 className="section">Records</h3>
            <div className="card list">
              {([['e1rm', bestE, `${Math.round(bestE!.bestE1rm * 10) / 10} kg`], ['weight', bestW, `${bestW!.topWeight} kg × ${bestW!.topReps}`], ['volume', bestV, `${Math.round(bestV!.volume).toLocaleString()} kg`]] as const).map(([k, p, v]) => (
                <div key={k} className="list-row pr-row">
                  <span className="avatar gold"><Icon name="trophy" size={18} /></span>
                  <div className="grow"><p><b>{PR_LABEL[k]}</b></p><p className="tiny muted">{fmtDate(p!.date)}</p></div>
                  <b className="num">{v}</b>
                </div>
              ))}
            </div>

            <h3 className="section">History</h3>
            <div className="card list">
              {[...hist].reverse().slice(0, 20).map((p) => (
                <div key={p.sessionId} className="list-row">
                  <div className="grow">
                    <p className="small"><b>{fmtDate(p.date)}</b>{p.prs.length > 0 && <span className="pill gold"><Icon name="trophy" size={12} />PR</span>}</p>
                    <p className="small muted">{p.sets.map((s) => `${s.weight}×${s.reps}`).join('  ·  ')}</p>
                  </div>
                  <span className="tiny muted right">e1RM<br /><b className="text">{Math.round(p.bestE1rm)}</b></span>
                </div>
              ))}
            </div>
          </>
        )}
        {ex?.cue && <p className="small muted" style={{ marginTop: 12 }}>Tip: {ex.cue}</p>}
      </div>
    </div>
  );
}
