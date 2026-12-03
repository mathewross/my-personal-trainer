import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { DayActivity } from '../lib/stats';
import { dayKey } from '../lib/stats';

function useWidth<T extends HTMLElement>(fallback = 320) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth || fallback);
    const ro = new ResizeObserver(() => setW(el.clientWidth || fallback));
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallback]);
  return [ref, w] as const;
}

/** Dismiss a tap-selected tooltip when tapping elsewhere. */
function useOutside(ref: React.RefObject<HTMLElement>, on: boolean, close: () => void) {
  useEffect(() => {
    if (!on) return;
    const h = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [on, ref, close]);
}

function niceTicks(min: number, max: number, count = 3) {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

const shortDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function Tip({ x, width, children }: { x: number; width: number; children: ReactNode }) {
  const tipW = 150;
  const left = Math.min(Math.max(0, x - tipW / 2), width - tipW);
  return <div className="chart-tip" style={{ left, width: tipW }}>{children}</div>;
}

export interface TrendPoint { t: number; v: number; mark?: boolean; note?: string }

/**
 * Single-series line chart over time with a crosshair tooltip. `invert` flips the y-axis
 * (for pace, where lower is better, so "up" still means "improving").
 */
export function TrendChart({ points, format, color = 'var(--accent)', height = 200, invert, ariaLabel, axisFormat, dots, hideLineDots }: {
  points: TrendPoint[];
  /** Optional raw readings drawn as faint dots behind the line (e.g. daily weights under a 7-day average). */
  dots?: TrendPoint[];
  hideLineDots?: boolean;
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  color?: string;
  height?: number;
  invert?: boolean;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const close = () => setHover(null);
  useOutside(ref, hover !== null, close);
  if (points.length < 2) return <p className="muted small">Not enough data for a trend yet.</p>;

  const padL = 40, padR = 10, padT = 46, padB = 22;
  const vs = [...points, ...(dots ?? [])].map((p) => p.v);
  const ticks = niceTicks(Math.min(...vs), Math.max(...vs));
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const t0 = Math.min(points[0].t, dots?.[0]?.t ?? Infinity), t1 = Math.max(points[points.length - 1].t, dots?.[dots.length - 1]?.t ?? -Infinity);
  const X = (t: number) => padL + ((t - t0) / (t1 - t0 || 1)) * (width - padL - padR);
  const Yr = (v: number) => (v - lo) / (hi - lo || 1);
  const Y = (v: number) => padT + (invert ? Yr(v) : 1 - Yr(v)) * (height - padT - padB);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
  const area = `${d}L${X(t1)},${height - padB}L${X(t0)},${height - padB}Z`;
  const showDots = points.length <= 40;

  const pick = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const x = clientX - r.left;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(X(p.t) - x) < Math.abs(X(points[best].t) - x)) best = i; });
    setHover(best);
  };
  const h = hover !== null ? points[hover] : null;
    const gid = `g${ariaLabel.replace(/\W/g, '')}`;

  return (
    <div className="chart" ref={ref} onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => e.pointerType === 'mouse' && pick(e.clientX)} onPointerLeave={(e) => e.pointerType === 'mouse' && close()}>
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={invert ? 0 : 0.22} />
            <stop offset="1" stopColor={color} stopOpacity={invert ? 0.22 : 0} />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={padL} x2={width - padR} y1={Y(v)} y2={Y(v)} className="grid" />
            <text x={padL - 6} y={Y(v) + 4} textAnchor="end" className="axis">{(axisFormat ?? format)(v)}</text>
          </g>
        ))}
        <text x={padL} y={height - 5} className="axis">{shortDate(t0)}</text>
        <text x={width - padR} y={height - 5} textAnchor="end" className="axis">{shortDate(t1)}</text>
        <path d={area} fill={`url(#${gid})`} />
        <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {dots?.map((p, i) => <circle key={`d${i}`} cx={X(p.t)} cy={Y(p.v)} r={3} fill="var(--muted)" opacity={0.55} />)}
        {showDots && !hideLineDots && points.map((p, i) => !p.mark && <circle key={i} cx={X(p.t)} cy={Y(p.v)} r={3} fill={color} stroke="var(--card)" strokeWidth={2} />)}
        {points.map((p, i) => p.mark && <circle key={`m${i}`} cx={X(p.t)} cy={Y(p.v)} r={5} fill="var(--gold)" stroke="var(--card)" strokeWidth={2} />)}
        {h && (
          <g>
            <line x1={X(h.t)} x2={X(h.t)} y1={padT} y2={height - padB} className="crosshair" />
            <circle cx={X(h.t)} cy={Y(h.v)} r={5.5} fill={h.mark ? 'var(--gold)' : color} stroke="var(--card)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {h && (
        <Tip x={X(h.t)} width={width}>
          <b>{format(h.v)}</b>
          <span>{new Date(h.t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit' })}</span>
          {h.note && <span>{h.note}</span>}
        </Tip>
      )}
    </div>
  );
}

export interface Bar { label: string; value: number; tip: string; current?: boolean }

/** Single-series bar chart with a tap/hover tooltip and an optional dashed target line. */
export function BarChart({ bars, format, color = 'var(--accent)', height = 184, target, targetLabel, ariaLabel }: {
  bars: Bar[];
  format: (v: number) => string;
  color?: string;
  height?: number;
  target?: number;
  targetLabel?: string;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const close = () => setHover(null);
  useOutside(ref, hover !== null, close);
  const padL = 36, padR = 4, padT = 44, padB = 20;
  const max = Math.max(...bars.map((b) => b.value), target ?? 0, 1);
  const ticks = niceTicks(0, max, 3);
  const hi = ticks[ticks.length - 1];
  const slot = (width - padL - padR) / bars.length;
  const bw = Math.max(3, slot - 2);
  const Y = (v: number) => padT + (1 - v / hi) * (height - padT - padB);
  const every = Math.ceil(bars.length / 6);

  const pick = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const i = Math.floor((clientX - r.left - padL) / slot);
    setHover(i >= 0 && i < bars.length ? i : null);
  };

  return (
    <div className="chart" ref={ref} onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => e.pointerType === 'mouse' && pick(e.clientX)} onPointerLeave={(e) => e.pointerType === 'mouse' && close()}>
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={padL} x2={width - padR} y1={Y(v)} y2={Y(v)} className="grid" />
            <text x={padL - 6} y={Y(v) + 4} textAnchor="end" className="axis">{format(v)}</text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = padL + i * slot + (slot - bw) / 2;
          const y = Y(b.value);
          const h = height - padB - y;
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={i} opacity={hover === null || hover === i ? 1 : 0.45}>
              {b.value > 0 && (
                <path d={`M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${y + h}Z`} fill={color} />
              )}
              {(bars.length - 1 - i) % every === 0 && (
                <text x={x + bw / 2} y={height - 5} textAnchor="middle" className={`axis ${b.current ? 'strong' : ''}`}>{b.label}</text>
              )}
            </g>
          );
        })}
        {target !== undefined && (
          <g>
            <line x1={padL} x2={width - padR} y1={Y(target)} y2={Y(target)} className="target" />
            {targetLabel && <text x={width - padR} y={Y(target) - 4} textAnchor="end" className="axis">{targetLabel}</text>}
          </g>
        )}
      </svg>
      {hover !== null && (
        <Tip x={padL + hover * slot + slot / 2} width={width}>
          <b>{format(bars[hover].value)}</b>
          <span>{bars[hover].tip}</span>
        </Tip>
      )}
    </div>
  );
}

/** GitHub-style activity grid: one column per week, Monday at the top. */
export function ActivityCalendar({ days }: { days: DayActivity[] }) {
  const [sel, setSel] = useState<DayActivity | null>(null);
  const weeks = days.length / 7;
  const today = dayKey(new Date());
  const cols = Array.from({ length: weeks }, (_, w) => days.slice(w * 7, w * 7 + 7));
  return (
    <div className="cal-wrap">
      <div className="cal" style={{ gridTemplateColumns: `14px repeat(${weeks}, 1fr)` }}>
        <div className="cal-col labels">{['M', '', 'W', '', 'F', '', 'S'].map((l, i) => <span key={i}>{l}</span>)}</div>
        {cols.map((col, w) => (
          <div key={w} className="cal-col">
            {col.map((d) => {
              const future = d.date.getTime() > Date.now();
              const kind = d.lifts.length && d.runs.length ? 'both' : d.lifts.length ? 'lift' : d.runs.length ? 'run' : 'none';
              return (
                <button
                  key={d.date.toISOString()}
                  className={`cal-cell ${kind} ${future ? 'future' : ''} ${dayKey(d.date) === today ? 'today' : ''} ${sel === d ? 'sel' : ''}`}
                  aria-label={`${d.date.toDateString()}: ${d.lifts.length} workouts, ${d.runs.length} runs`}
                  onClick={() => setSel(sel === d ? null : d)}
                  disabled={future}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="cal-foot">
        {sel ? (
          <span className="small">
            <b>{sel.date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</b>
            {': '}
            {[...sel.lifts.map((s) => s.templateName), ...sel.runs.map((r) => `${r.distanceKm} km run`)].join(' · ') || 'rest'}
          </span>
        ) : (
          <span className="legend">
            <span><i className="sw lift" />Lift</span>
            <span><i className="sw run" />Run</span>
            <span><i className="sw both" />Both</span>
          </span>
        )}
      </div>
    </div>
  );
}

/** Small progress ring for "x of y" stats. */
export function Ring({ value, max, color = 'var(--accent)', size = 56, children }: { value: number; max: number; color?: string; size?: number; children?: ReactNode }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, max ? value / max : 0);
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={6} />
        {f > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}

/** Tiny inline sparkline (no axes) for list rows. */
export function Spark({ values, color = 'var(--accent)', width = 72, height = 28 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...values), max = Math.max(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (width - 4) + 2},${height - 3 - ((v - min) / (max - min || 1)) * (height - 6)}`);
  return (
    <svg width={width} height={height} aria-hidden>
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
