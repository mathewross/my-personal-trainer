// Pulls runs from Intervals.icu (which receives them from Garmin Connect) using the athlete's personal API key.
// API: GET /api/v1/athlete/{id}/activities?oldest=YYYY-MM-DD with HTTP Basic auth "API_KEY:<key>".
import { getState, setState } from '../store';
import type { Run } from '../types';
import { dedupe, makeRun } from './importers';
import { canNativeHttp, nativeGet } from './native';

interface IcuActivity {
  id: string;
  type?: string;
  name?: string;
  start_date?: string;
  start_date_local?: string;
  distance?: number; // metres
  moving_time?: number; // seconds
  elapsed_time?: number;
  average_heartrate?: number;
  source?: string;
  _note?: string;
}

const RUN_TYPES = /run/i; // Run, TrailRun, VirtualRun (treadmill)
const ymd = (d: Date) => d.toISOString().slice(0, 10);

async function get(url: string, key: string) {
  const auth = 'Basic ' + btoa(`API_KEY:${key}`);
  try {
    const r = await fetch(url, { headers: { Authorization: auth } });
    return { status: r.status, body: await r.text() };
  } catch (e) {
    // Network error or CORS block: retry through the Android app if available.
    if (canNativeHttp()) return nativeGet(url, auth);
    throw new Error(
      /Failed to fetch|NetworkError|Load failed/i.test((e as Error).message)
        ? "Couldn't reach Intervals.icu from the browser. Use the Android app (update it from Me if sync still fails there), or check your connection."
        : (e as Error).message,
    );
  }
}

export function toRun(a: IcuActivity): Run | null {
  if (!a.type || !RUN_TYPES.test(a.type)) return null;
  const startIso = a.start_date ?? a.start_date_local;
  if (!startIso || !a.distance) return null;
  const run = makeRun({
    start: new Date(startIso),
    distanceKm: a.distance / 1000,
    durationSec: a.moving_time || a.elapsed_time || 0,
    avgHr: a.average_heartrate,
    name: a.name,
    source: 'intervals',
  });
  return run && { ...run, externalKey: `icu:${a.id}` };
}

export interface SyncResult { added: number; found: number; skippedStrava: number; message: string }

/** Fetch runs since `since` (default: 14 days before the last sync, or 12 months on first sync) and add new ones. */
export async function syncIntervals(opts: { since?: Date } = {}): Promise<SyncResult> {
  const s = getState();
  const cfg = s.intervals;
  if (!cfg?.apiKey) throw new Error('Add your Intervals.icu API key first.');
  const since = opts.since ?? (cfg.lastSync ? new Date(new Date(cfg.lastSync).getTime() - 14 * 86400000) : new Date(Date.now() - 365 * 86400000));
  const athlete = (cfg.athleteId || '0').trim();
  const url = `https://intervals.icu/api/v1/athlete/${encodeURIComponent(athlete)}/activities?oldest=${ymd(since)}&newest=${ymd(new Date(Date.now() + 86400000))}`;
  const res = await get(url, cfg.apiKey.trim());
  if (res.status === 401 || res.status === 403) throw new Error('Intervals.icu rejected the API key. Check it in Intervals.icu → Settings → Developer Settings.');
  if (res.status === 404) throw new Error('Athlete not found. Leave the athlete ID empty, or copy it from Intervals.icu → Settings (it starts with "i").');
  if (res.status !== 200) throw new Error(`Intervals.icu returned an error (${res.status}).`);
  let list: IcuActivity[];
  try { list = JSON.parse(res.body); } catch { throw new Error('Unexpected response from Intervals.icu.'); }

  const skippedStrava = list.filter((a) => a.source === 'STRAVA' && !a.distance).length;
  const known = new Set(s.runs.map((r) => r.externalKey).filter(Boolean));
  const runs = list.map(toRun).filter((r): r is Run => !!r && !known.has(r.externalKey));
  const fresh = dedupe(s.runs, runs);
  const message = fresh.length ? `Added ${fresh.length} new run${fresh.length === 1 ? '' : 's'}.` : 'Up to date.';
  setState((st) => ({
    ...st,
    runs: [...st.runs, ...fresh].sort((a, b) => a.date.localeCompare(b.date)),
    intervals: { ...st.intervals!, lastSync: new Date().toISOString(), lastResult: message },
  }));
  return { added: fresh.length, found: runs.length, skippedStrava, message };
}

/** Background sync on app open / return, at most every 20 minutes. Silent on failure (shown in settings). */
export async function autoSyncIntervals() {
  const cfg = getState().intervals;
  if (!cfg?.apiKey) return;
  if (cfg.lastSync && Date.now() - new Date(cfg.lastSync).getTime() < 20 * 60000) return;
  try {
    await syncIntervals();
  } catch (e) {
    setState((st) => ({ ...st, intervals: { ...st.intervals!, lastResult: `Sync failed: ${(e as Error).message}` } }));
  }
}
