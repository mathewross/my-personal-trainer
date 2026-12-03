import { getState, replaceState, resetState, setState, useStore } from '../store';
import { EQUIPMENT } from '../data/exercises';
import { DAY_SHORT } from '../lib/coach';
import { MUSCLES } from '../data/muscles';
import type { AppState } from '../types';
import { Diagnostics } from './Diagnostics';
import { inAndroidApp, saveFile } from '../lib/native';
import { blobToDataUrl, dataUrlToBlob, getPhoto, putPhoto } from '../lib/photos';

export function Me() {
  const { profile, availability, equipment, focusMuscles = [], theme = 'dark' } = useStore((s) => s);
  const setProfile = (patch: Partial<AppState['profile']>) => setState((s) => ({ ...s, profile: { ...s.profile, ...patch } }));

  const exportData = async () => {
    const s = getState();
    const photos: Record<string, string> = {};
    for (const c of s.checkIns) for (const p of c.photos) {
      const b = await getPhoto(p.id);
      if (b) photos[p.id] = await blobToDataUrl(b);
    }
    const blob = new Blob([JSON.stringify({ ...s, _photos: photos })], { type: 'application/json' });
    await saveFile(`trainer-backup-${new Date().toISOString().slice(0, 10)}.json`, blob);
  };

  const importData = (file: File) => {
    file.text().then((t) => {
      try {
        const { _photos, ...data } = JSON.parse(t) as AppState & { _photos?: Record<string, string> };
        if (!Array.isArray(data.sessions)) throw new Error();
        if (!confirm('Replace all current data with this backup?')) return;
        Promise.all(Object.entries(_photos ?? {}).map(async ([id, url]) => putPhoto(id, await dataUrlToBlob(url))))
          .then(() => replaceState(data))
          .catch(() => alert('Data restored, but some photos could not be.'));
      } catch {
        alert("That file doesn't look like a trainer backup.");
      }
    });
  };

  const daysOn = availability.days.filter(Boolean).length;

  return (
    <div className="screen">
      <header className="hero"><h1>Me</h1></header>

      <div className="card">
        <h3>Profile</h3>
        <label>Name<input value={profile.name} onChange={(e) => setProfile({ name: e.target.value })} /></label>
        <div className="row">
          <label>Height (cm)<input type="number" inputMode="decimal" value={profile.heightCm ?? ''} onChange={(e) => setProfile({ heightCm: Number(e.target.value) || undefined })} /></label>
          <label>Weight (kg)<input type="number" inputMode="decimal" value={profile.weightKg ?? ''} onChange={(e) => setProfile({ weightKg: Number(e.target.value) || undefined })} /></label>
        </div>
        <label>Goals<textarea rows={3} value={profile.goals} onChange={(e) => setProfile({ goals: e.target.value })} /></label>
      </div>

      <div className="card">
        <h3>Focus muscles</h3>
        <p className="muted small">Pick up to 3 to prioritise. Their weekly set target goes up from 10 to 14, and the review and Claude will push them.</p>
        <div className="chips">
          {MUSCLES.map((m) => {
            const on = focusMuscles.includes(m.id);
            return (
              <button key={m.id} className={`chip ${on ? 'on' : ''}`} disabled={!on && focusMuscles.length >= 3} style={!on && focusMuscles.length >= 3 ? { opacity: 0.45 } : undefined}
                onClick={() => setState((s) => ({ ...s, focusMuscles: on ? (s.focusMuscles ?? []).filter((x) => x !== m.id) : [...(s.focusMuscles ?? []), m.id] }))}>{m.label}</button>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h3>When can you train?</h3>
        <div className="chips">
          {DAY_SHORT.map((d, i) => (
            <button key={d} className={`chip ${availability.days[i] ? 'on' : ''}`} onClick={() => setState((s) => ({ ...s, availability: { ...s.availability, days: s.availability.days.map((x, j) => (j === i ? !x : x)) } }))}>{d}</button>
          ))}
        </div>
        <label>Minutes per session: <b>{availability.minutes}</b>
          <input type="range" min={20} max={120} step={5} value={availability.minutes} onChange={(e) => setState((s) => ({ ...s, availability: { ...s.availability, minutes: Number(e.target.value) } }))} />
        </label>
        <p className="muted small">
          {daysOn} day{daysOn === 1 ? '' : 's'} a week →{' '}
          {daysOn <= 2 ? `${daysOn} lift${daysOn === 1 ? '' : 's'}, no runs` : daysOn <= 4 ? `2 lifts + ${daysOn - 2} run${daysOn - 2 === 1 ? '' : 's'}` : `3 lifts + ${daysOn - 3} runs`}, spread out for recovery.
        </p>
      </div>

      <div className="card">
        <h3>My gym's equipment</h3>
        <p className="muted small">Untick anything your gym doesn't have. Workouts will auto-swap to an alternative.</p>
        <div className="checks">
          {EQUIPMENT.map((q) => (
            <label key={q.id} className="check-row">
              <input type="checkbox" checked={equipment.includes(q.id)} onChange={(e) => setState((s) => ({ ...s, equipment: e.target.checked ? [...s.equipment, q.id] : s.equipment.filter((x) => x !== q.id) }))} />
              {q.label}
            </label>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Appearance</h3>
        <div className="segment" style={{ marginTop: 8 }}>
          {(['dark', 'light', 'auto'] as const).map((t) => <button key={t} className={theme === t ? 'on' : ''} onClick={() => setState((s) => ({ ...s, theme: t }))}>{t === 'auto' ? 'Match phone' : t[0].toUpperCase() + t.slice(1)}</button>)}
        </div>
      </div>

      <div className="card">
        <h3>Your data</h3>
        <p className="muted small">Everything (including photos) is stored only on this device. Export a backup every few weeks and keep it in Google Drive or similar. Clearing Chrome's site data or losing the phone without a backup loses your history.</p>
        <div className="row">
          <button className="ghost" onClick={exportData}>Export backup</button>
          <label className="ghost file-btn">Import backup<input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} /></label>
        </div>
        <button className="ghost danger" onClick={() => confirm('Erase ALL data and start over?') && resetState()}>Reset everything</button>
      </div>
      {!inAndroidApp() && /Android/i.test(navigator.userAgent) && (
        <div className="card">
          <h3>Android app</h3>
          <p className="muted small">Can't install from Chrome? Download the app directly. It opens this same site full-screen, with proper sharing and saving. Its data is separate from Chrome's, so export a backup here first and import it in the app.</p>
          <a className="primary big file-pick" href="my-personal-trainer.apk" download>Download Android app (.apk)</a>
        </div>
      )}
      <Diagnostics />
      <p className="tiny muted" style={{ textAlign: 'center' }}>Version {__BUILD__} UTC</p>
    </div>
  );
}
