import { useEffect, useState } from 'react';
import { isStandalone, useCanInstall } from '../lib/install';

/** Shows what the browser reports about installability, to debug "no install option". */
export function Diagnostics() {
  const canInstall = useCanInstall();
  const [rows, setRows] = useState<[string, string][]>([]);

  useEffect(() => {
    (async () => {
      const out: [string, string][] = [];
      out.push(['Page URL', location.href]);
      out.push(['Secure context', String(window.isSecureContext)]);
      out.push(['Display mode', isStandalone() ? 'standalone (installed)' : 'browser tab']);
      const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]');
      out.push(['Manifest link', link?.href ?? 'missing']);
      try {
        const r = await fetch(link!.href, { cache: 'no-store' });
        const m = await r.json();
        out.push(['Manifest fetch', `${r.status} ${r.headers.get('content-type') ?? ''}`]);
        out.push(['Manifest start_url / scope', `${new URL(m.start_url, link!.href).href} / ${new URL(m.scope, link!.href).href}`]);
        for (const ic of m.icons ?? []) {
          const ir = await fetch(new URL(ic.src, link!.href), { cache: 'no-store' });
          out.push([`Icon ${ic.sizes} ${ic.purpose ?? ''}`, `${ir.status} ${ir.headers.get('content-type') ?? ''}`]);
        }
      } catch (e) {
        out.push(['Manifest fetch', 'FAILED: ' + (e as Error).message]);
      }
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        out.push(['Service worker', reg ? `${reg.active ? 'active' : 'not active'} · scope ${reg.scope}` : 'not registered']);
        out.push(['Page controlled by SW', String(!!navigator.serviceWorker.controller)]);
      } else out.push(['Service worker', 'unsupported']);
      const rel = (navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> }).getInstalledRelatedApps;
      if (rel) out.push(['Installed related apps', String((await rel.call(navigator)).length)]);
      out.push(['User agent', navigator.userAgent]);
      setRows(out);
    })();
  }, []);

  return (
    <details className="card">
      <summary><b>Install diagnostics</b></summary>
      <p className="small">Chrome install prompt available: <b>{canInstall ? 'yes' : 'no'}</b></p>
      <table className="diag">
        <tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody>
      </table>
      <button className="ghost small-btn" onClick={() => navigator.clipboard?.writeText(rows.map((r) => r.join(': ')).join('\n') + `\nprompt available: ${canInstall}`)}>Copy</button>
    </details>
  );
}
