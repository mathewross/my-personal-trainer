// Bridge to the Android app wrapper (window.AndroidBridge). Falls back to browser APIs.

interface Bridge {
  isApp(): boolean;
  copyText(text: string): void;
  shareFiles(filesJson: string, text: string): void;
  saveFile(name: string, mime: string, base64: string): void;
}

const bridge = (): Bridge | undefined => (window as unknown as { AndroidBridge?: Bridge }).AndroidBridge;

export const inAndroidApp = () => !!bridge();

async function toBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function copyText(text: string): Promise<boolean> {
  const b = bridge();
  if (b) { b.copyText(text); return true; }
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Save a file to the device (Downloads in the app, a browser download otherwise). */
export async function saveFile(name: string, blob: Blob) {
  const b = bridge();
  if (b) { b.saveFile(name, blob.type || 'application/octet-stream', await toBase64(blob)); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

/** Open the system share sheet with files. Returns false if sharing isn't available. */
export async function shareFiles(files: File[], text: string): Promise<boolean> {
  const b = bridge();
  if (b) {
    const payload = await Promise.all(files.map(async (f) => ({ name: f.name, mime: f.type || 'application/octet-stream', base64: await toBase64(f) })));
    b.shareFiles(JSON.stringify(payload), text);
    return true;
  }
  if (navigator.canShare?.({ files })) {
    await navigator.share({ files, title: 'Coach pack', text });
    return true;
  }
  return false;
}

/* ---------- Native HTTP (Android app only) ---------- */
// Used when a site blocks direct browser requests (CORS). The app makes the request and calls back.
type NativeHttp = { httpGet?(id: string, url: string, auth: string): void };
const pending = new Map<string, (r: { status: number; body: string }) => void>();
(window as unknown as { __nativeHttp: (id: string, status: number, body: string) => void }).__nativeHttp = (id, status, body) => {
  pending.get(id)?.({ status, body });
  pending.delete(id);
};
export const canNativeHttp = () => typeof (bridge() as (Bridge & NativeHttp) | undefined)?.httpGet === 'function';
export function nativeGet(url: string, auth: string): Promise<{ status: number; body: string }> {
  const b = bridge() as Bridge & NativeHttp;
  const id = Math.random().toString(36).slice(2);
  return new Promise((resolve, reject) => {
    pending.set(id, resolve);
    setTimeout(() => { if (pending.delete(id)) reject(new Error('Request timed out')); }, 30000);
    b.httpGet!(id, url, auth);
  });
}
