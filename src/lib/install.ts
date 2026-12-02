import { useSyncExternalStore } from 'react';

// Chrome fires beforeinstallprompt when the app is installable; keep it so we can show our own button.
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

let deferred: InstallEvent | null = null;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallEvent;
  notify();
});
window.addEventListener('appinstalled', () => { deferred = null; notify(); });

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches;

export function useCanInstall() {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => !!deferred && !isStandalone());
}

export async function promptInstall() {
  if (!deferred) return;
  await deferred.prompt();
  await deferred.userChoice;
  deferred = null;
  notify();
}
