// Minimal Garmin FIT reader: extracts session summaries (message 18) only.
// Spec: https://developer.garmin.com/fit/protocol/

const FIT_EPOCH = 631065600; // 1989-12-31T00:00:00Z in unix seconds

export interface FitSession {
  start: Date;
  sport: number; // 1 = running
  elapsedSec?: number;
  timerSec?: number;
  distanceM?: number;
  avgHr?: number;
}

interface FieldDef { num: number; size: number; base: number }
interface Def { global: number; little: boolean; fields: FieldDef[]; devSize: number }

export function parseFit(buf: ArrayBuffer): FitSession[] {
  const v = new DataView(buf);
  const headerSize = v.getUint8(0);
  if (buf.byteLength < 12 || String.fromCharCode(v.getUint8(8), v.getUint8(9), v.getUint8(10), v.getUint8(11)) !== '.FIT') {
    throw new Error('Not a FIT file');
  }
  const dataSize = v.getUint32(4, true);
  const end = Math.min(buf.byteLength, headerSize + dataSize);
  const defs: Record<number, Def> = {};
  const sessions: FitSession[] = [];
  let p = headerSize;

  const read = (off: number, size: number, little: boolean): number | undefined => {
    if (size === 1) { const x = v.getUint8(off); return x === 0xff ? undefined : x; }
    if (size === 2) { const x = v.getUint16(off, little); return x === 0xffff ? undefined : x; }
    if (size === 4) { const x = v.getUint32(off, little); return x === 0xffffffff ? undefined : x; }
    return undefined;
  };

  while (p < end) {
    const h = v.getUint8(p++);
    if (h & 0x80) {
      // compressed timestamp header → data message
      const local = (h >> 5) & 0x03;
      p = readData(defs[local], p);
      continue;
    }
    const local = h & 0x0f;
    if (h & 0x40) {
      const hasDev = (h & 0x20) !== 0;
      const little = v.getUint8(p + 1) === 0;
      const global = v.getUint16(p + 2, little);
      const n = v.getUint8(p + 4);
      p += 5;
      const fields: FieldDef[] = [];
      for (let i = 0; i < n; i++, p += 3) fields.push({ num: v.getUint8(p), size: v.getUint8(p + 1), base: v.getUint8(p + 2) });
      let devSize = 0;
      if (hasDev) {
        const nd = v.getUint8(p++);
        for (let i = 0; i < nd; i++, p += 3) devSize += v.getUint8(p + 1);
      }
      defs[local] = { global, little, fields, devSize };
    } else {
      p = readData(defs[local], p);
    }
  }
  return sessions;

  function readData(def: Def | undefined, off: number): number {
    if (!def) throw new Error('Corrupt FIT file (missing definition)');
    if (def.global === 18) {
      const vals: Record<number, number | undefined> = {};
      let o = off;
      for (const f of def.fields) {
        vals[f.num] = read(o, f.size, def.little);
        o += f.size;
      }
      if (vals[2] !== undefined) {
        sessions.push({
          start: new Date((vals[2] + FIT_EPOCH) * 1000),
          sport: vals[5] ?? 0,
          elapsedSec: vals[7] !== undefined ? vals[7] / 1000 : undefined,
          timerSec: vals[8] !== undefined ? vals[8] / 1000 : undefined,
          distanceM: vals[9] !== undefined ? vals[9] / 100 : undefined,
          avgHr: vals[16],
        });
      }
    }
    return off + def.fields.reduce((a, f) => a + f.size, 0) + def.devSize;
  }
}
