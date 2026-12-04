import { unzipSync, gunzipSync } from 'fflate';
import { parseFit } from './fit';
import { uid } from '../store';
import type { Run, RunSource, RunType } from '../types';

export interface ImportResult {
  runs: Run[];
  skippedNonRuns: number;
  errors: string[];
}

const RUN_WORDS = /run|jog|trail|treadmill|track/i;

export function makeRun(p: {
  start: Date;
  distanceKm: number;
  durationSec: number;
  avgHr?: number;
  name?: string;
  source: RunSource;
}): Run | null {
  if (!(p.distanceKm > 0.2) || !(p.durationSec > 60) || isNaN(p.start.getTime())) return null;
  const pace = p.durationSec / p.distanceKm;
  if (pace < 120 || pace > 1200) return null; // outside 2–20 min/km → bad units/data
  const name = (p.name ?? '').toLowerCase();
  let type: RunType = 'easy';
  if (/race|parkrun|10k race|marathon|half/.test(name)) type = 'race';
  else if (/interval|rep|fartlek|track/.test(name)) type = 'intervals';
  else if (/tempo|threshold/.test(name)) type = 'tempo';
  else if (p.distanceKm >= 14) type = 'long';
  return {
    id: uid(),
    date: p.start.toISOString(),
    distanceKm: Math.round(p.distanceKm * 100) / 100,
    durationSec: Math.round(p.durationSec),
    type,
    avgHr: p.avgHr && p.avgHr > 40 ? Math.round(p.avgHr) : undefined,
    notes: p.name || undefined,
    source: p.source,
    externalKey: Math.round(p.start.getTime() / 60000).toString(),
  };
}

// ---------- CSV (Strava activities.csv) ----------
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { f += '"'; i++; } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

function parseStravaDate(s: string): Date {
  // e.g. "Mar 5, 2023, 7:12:45 AM" (UTC)
  const cleaned = s.replace(/(\d{4}),/, '$1');
  const d = new Date(cleaned + ' UTC');
  return isNaN(d.getTime()) ? new Date(s) : d;
}

export function parseStravaCsv(text: string): ImportResult {
  const rows = parseCsv(text);
  const head = rows[0]?.map((h) => h.trim()) ?? [];
  const idx = (name: string) => head.indexOf(name);
  const iDate = idx('Activity Date');
  const iType = idx('Activity Type');
  const iName = idx('Activity Name');
  const iElapsed = idx('Elapsed Time');
  const iMoving = idx('Moving Time');
  const iDist = idx('Distance'); // first "Distance" column is km
  const iHr = idx('Average Heart Rate');
  if (iDate < 0 || iType < 0 || iDist < 0) {
    return { runs: [], skippedNonRuns: 0, errors: ["This doesn't look like Strava's activities.csv."] };
  }
  const out: ImportResult = { runs: [], skippedNonRuns: 0, errors: [] };
  for (const r of rows.slice(1)) {
    if (!RUN_WORDS.test(r[iType] ?? '')) { out.skippedNonRuns++; continue; }
    let dist = parseFloat((r[iDist] ?? '').replace(/,/g, ''));
    if (dist > 500) dist = dist / 1000; // metres
    const moving = iMoving >= 0 ? parseFloat(r[iMoving]) : NaN;
    const elapsed = parseFloat(r[iElapsed]);
    const run = makeRun({
      start: parseStravaDate(r[iDate]),
      distanceKm: dist,
      durationSec: moving > 0 ? moving : elapsed,
      avgHr: iHr >= 0 ? parseFloat(r[iHr]) : undefined,
      name: iName >= 0 ? r[iName] : undefined,
      source: 'strava',
    });
    if (run) out.runs.push(run);
  }
  return out;
}

// ---------- Garmin Connect bulk export (summarizedActivities.json) ----------
export function parseGarminSummaries(json: unknown): ImportResult {
  const out: ImportResult = { runs: [], skippedNonRuns: 0, errors: [] };
  const list: Record<string, unknown>[] = [];
  const walk = (x: unknown) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') {
      const o = x as Record<string, unknown>;
      if (Array.isArray(o.summarizedActivitiesExport)) list.push(...(o.summarizedActivitiesExport as Record<string, unknown>[]));
      else if ('activityType' in o && ('distance' in o || 'duration' in o)) list.push(o);
    }
  };
  walk(json);
  for (const a of list) {
    const t = a.activityType;
    const typeKey = typeof t === 'string' ? t : (t as { typeKey?: string } | undefined)?.typeKey ?? '';
    if (!RUN_WORDS.test(typeKey)) { out.skippedNonRuns++; continue; }
    const startMs = Number(a.startTimeGmt ?? a.beginTimestamp ?? a.startTimeLocal);
    let dur = Number(a.movingDuration ?? a.duration);
    if (dur > 100000) dur = dur / 1000; // ms → s
    const raw = Number(a.distance);
    // Garmin exports have used both cm and m; pick the unit that gives a plausible pace.
    const asM = raw / 1000, asCm = raw / 100000;
    const plausible = (km: number) => km > 0 && dur / km > 150 && dur / km < 1200;
    const km = plausible(asCm) ? asCm : asM;
    const run = makeRun({ start: new Date(startMs), distanceKm: km, durationSec: dur, avgHr: Number(a.avgHr) || undefined, name: String(a.name ?? ''), source: 'garmin' });
    if (run) out.runs.push(run);
  }
  return out;
}

// ---------- GPX / TCX ----------
const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;
function haversine(a: [number, number], b: [number, number]) {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function parseGpx(text: string): ImportResult {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const pts = Array.from(doc.getElementsByTagName('trkpt'));
  if (pts.length < 2) return { runs: [], skippedNonRuns: 0, errors: ['GPX file has no track points.'] };
  const type = doc.getElementsByTagName('type')[0]?.textContent ?? 'running';
  if (!RUN_WORDS.test(type) && !/^\d+$/.test(type)) return { runs: [], skippedNonRuns: 1, errors: [] };
  let dist = 0;
  const hrs: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const hr = pts[i].getElementsByTagNameNS('*', 'hr')[0]?.textContent;
    if (hr) hrs.push(Number(hr));
    if (i) {
      const a = pts[i - 1], b = pts[i];
      dist += haversine([+a.getAttribute('lat')!, +a.getAttribute('lon')!], [+b.getAttribute('lat')!, +b.getAttribute('lon')!]);
    }
  }
  const time = (el: Element) => new Date(el.getElementsByTagName('time')[0]?.textContent ?? '');
  const start = time(pts[0]);
  const dur = (time(pts[pts.length - 1]).getTime() - start.getTime()) / 1000;
  const name = doc.getElementsByTagName('name')[0]?.textContent ?? undefined;
  const run = makeRun({ start, distanceKm: dist / 1000, durationSec: dur, avgHr: hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : undefined, name, source: 'file' });
  return { runs: run ? [run] : [], skippedNonRuns: 0, errors: run ? [] : ['Could not read a valid run from GPX.'] };
}

export function parseTcx(text: string): ImportResult {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const out: ImportResult = { runs: [], skippedNonRuns: 0, errors: [] };
  for (const act of Array.from(doc.getElementsByTagName('Activity'))) {
    if (!RUN_WORDS.test(act.getAttribute('Sport') ?? '')) { out.skippedNonRuns++; continue; }
    const laps = Array.from(act.getElementsByTagName('Lap'));
    let dist = 0, dur = 0, hrSum = 0, hrW = 0;
    for (const l of laps) {
      const d = Number(l.getElementsByTagName('DistanceMeters')[0]?.textContent ?? 0);
      const t = Number(l.getElementsByTagName('TotalTimeSeconds')[0]?.textContent ?? 0);
      const hr = Number(l.getElementsByTagName('AverageHeartRateBpm')[0]?.getElementsByTagName('Value')[0]?.textContent ?? 0);
      dist += d; dur += t;
      if (hr) { hrSum += hr * t; hrW += t; }
    }
    const start = new Date(act.getElementsByTagName('Id')[0]?.textContent ?? laps[0]?.getAttribute('StartTime') ?? '');
    const run = makeRun({ start, distanceKm: dist / 1000, durationSec: dur, avgHr: hrW ? hrSum / hrW : undefined, source: 'file' });
    if (run) out.runs.push(run);
  }
  return out;
}

export function parseFitRuns(buf: ArrayBuffer): ImportResult {
  const out: ImportResult = { runs: [], skippedNonRuns: 0, errors: [] };
  for (const s of parseFit(buf)) {
    if (s.sport !== 1) { out.skippedNonRuns++; continue; }
    const run = makeRun({ start: s.start, distanceKm: (s.distanceM ?? 0) / 1000, durationSec: s.timerSec ?? s.elapsedSec ?? 0, avgHr: s.avgHr, source: 'garmin' });
    if (run) out.runs.push(run);
  }
  return out;
}

// ---------- Entry point ----------
const dec = new TextDecoder();

function merge(into: ImportResult, r: ImportResult) {
  into.runs.push(...r.runs);
  into.skippedNonRuns += r.skippedNonRuns;
  into.errors.push(...r.errors);
}

function parseEntry(name: string, bytes: Uint8Array, out: ImportResult, inZip: boolean) {
  const lower = name.toLowerCase();
  try {
    if (lower.endsWith('.gz')) return parseEntry(name.slice(0, -3), gunzipSync(bytes), out, inZip);
    if (lower.endsWith('activities.csv') || (!inZip && lower.endsWith('.csv'))) merge(out, parseStravaCsv(dec.decode(bytes)));
    else if (lower.includes('summarizedactivities') && lower.endsWith('.json')) merge(out, parseGarminSummaries(JSON.parse(dec.decode(bytes))));
    else if (!inZip && lower.endsWith('.json')) merge(out, parseGarminSummaries(JSON.parse(dec.decode(bytes))));
    else if (lower.endsWith('.gpx')) merge(out, parseGpx(dec.decode(bytes)));
    else if (lower.endsWith('.tcx')) merge(out, parseTcx(dec.decode(bytes).trim()));
    else if (lower.endsWith('.fit')) merge(out, parseFitRuns(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer));
  } catch (e) {
    out.errors.push(`${name}: ${(e as Error).message}`);
  }
}

export async function importFiles(files: File[]): Promise<ImportResult> {
  const out: ImportResult = { runs: [], skippedNonRuns: 0, errors: [] };
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (file.name.toLowerCase().endsWith('.zip')) {
      // Strava zip: the summary CSV is enough (activity files duplicate it).
      let hasCsv = false;
      const entries = unzipSync(bytes, {
        filter: (f) => {
          const n = f.name.toLowerCase();
          if (n.endsWith('activities.csv')) hasCsv = true;
          return /activities\.csv$|summarizedactivities.*\.json$|\.(gpx|tcx|fit)(\.gz)?$/.test(n);
        },
      });
      for (const [name, data] of Object.entries(entries)) {
        if (hasCsv && !name.toLowerCase().endsWith('activities.csv')) continue;
        parseEntry(name, data, out, true);
      }
      if (!Object.keys(entries).length) out.errors.push(`${file.name}: no run data found in the zip.`);
    } else {
      parseEntry(file.name, bytes, out, false);
    }
  }
  return out;
}

/** Drop runs that match an existing one (same start minute ±2, distance within 5%). */
export function dedupe(existing: Run[], incoming: Run[]) {
  const all = [...existing];
  const fresh: Run[] = [];
  for (const r of incoming) {
    const t = new Date(r.date).getTime();
    const close = (x: Run) => Math.abs(x.distanceKm - r.distanceKm) / r.distanceKm < 0.05;
    const dup = all.some((x) =>
      close(x) &&
      (Math.abs(new Date(x.date).getTime() - t) < 15 * 60000 ||
        // manual entries only have a date, so match on the calendar day
        (x.source === 'manual' && x.date.slice(0, 10) === r.date.slice(0, 10))));
    if (!dup) { fresh.push(r); all.push(r); }
  }
  return fresh;
}
