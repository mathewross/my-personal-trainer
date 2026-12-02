import { useState } from 'react';
import { getState, setState, useStore } from '../store';
import { analyze, type Insight } from '../lib/insights';
import { applyReply, buildCoachPack, extractReply, previewChanges, projectInstructions, type CoachReply, type PreviewItem } from '../lib/coachPack';
import { STUDIES, STUDY_BY_ID, pubmedUrl, researchMarkdown } from '../data/research';
import { getPhoto } from '../lib/photos';
import { fmtDate } from '../lib/coach';

const ICON = { good: '✓', info: 'i', warn: '!' };

export function InsightCard({ i }: { i: Insight }) {
  return (
    <details className={`card insight ${i.level}`}>
      <summary><span className="badge">{ICON[i.level]}</span><span>{i.title}</span></summary>
      <p className="small">{i.detail}</p>
      {i.refs.map((r) => STUDY_BY_ID[r] && (
        <p key={r} className="tiny muted ref">📄 <a href={pubmedUrl(STUDY_BY_ID[r])} target="_blank" rel="noreferrer">{STUDY_BY_ID[r].citation}</a></p>
      ))}
    </details>
  );
}

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name;
  a.click();
}

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export function Coach({ onCheckIn }: { onCheckIn: () => void }) {
  const state = useStore((s) => s);
  const insights = analyze(state);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [status, setStatus] = useState('');
  const [reply, setReply] = useState('');
  const [parsed, setParsed] = useState<{ reply: CoachReply; items: PreviewItem[] } | null>(null);
  const [accept, setAccept] = useState<boolean[]>([]);
  const [err, setErr] = useState('');
  const assessment = state.coachLog.length === 0;
  const lastCi = state.checkIns[state.checkIns.length - 1];
  const ciFresh = lastCi && Date.now() - new Date(lastCi.date).getTime() < 3 * 86400000;

  const sendPack = async () => {
    setStatus('Preparing…');
    const s = getState();
    const photoFiles: File[] = [];
    if (includePhotos) {
      const withPhotos = s.checkIns.filter((c) => c.photos.length);
      const pick = withPhotos.length > 1 ? [withPhotos[0], withPhotos[withPhotos.length - 1]] : withPhotos;
      for (const c of pick)
        for (const p of c.photos) {
          const b = await getPhoto(p.id);
          if (b) photoFiles.push(new File([b], `${c.date.slice(0, 10)}-${p.pose}.jpg`, { type: 'image/jpeg' }));
        }
    }
    const text = buildCoachPack(s, { assessment, photoNames: photoFiles.map((f) => f.name) });
    const packFile = new File([text], `coach-pack-${new Date().toISOString().slice(0, 10)}.txt`, { type: 'text/plain' });
    const files = [packFile, ...photoFiles];
    try {
      if (navigator.canShare?.({ files })) {
        await navigator.share({ files, title: 'Coach pack', text: 'Here is my latest coach pack. Please review it as described in the project instructions.' });
        setStatus('Shared. Now paste Claude’s reply below.');
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') { setStatus(''); return; }
    }
    const ok = await copy(text);
    download(packFile.name, text);
    setStatus(ok ? 'Copied to clipboard and downloaded. Paste it into your Claude project chat (attach photos from your gallery).' : 'Downloaded the pack file. Attach it in your Claude project chat.');
  };

  const parse = () => {
    setErr('');
    try {
      const r = extractReply(reply);
      const items = previewChanges(getState(), r);
      setParsed({ reply: r, items });
      setAccept(items.map((i) => i.ok));
    } catch (e) {
      setErr((e as Error).message);
      setParsed(null);
    }
  };

  const apply = () => {
    if (!parsed) return;
    const chosen = parsed.items.filter((_, i) => accept[i]);
    setState((s) => applyReply(s, parsed.reply, reply, chosen));
    setParsed(null);
    setReply('');
    setStatus('Imported. Your plan and coach log are updated.');
  };

  return (
    <div className="screen">
      <header className="hero">
        <h1>Coach</h1>
        <p className="muted">Automatic review after every session, plus check-ins with Claude.</p>
      </header>

      {state.coach.focus?.length ? (
        <div className="card accent">
          <p className="eyebrow">Current focus (from Claude)</p>
          <ul className="focus">{state.coach.focus.map((f, i) => <li key={i}>{f}</li>)}</ul>
          {state.coach.nextCheckIn && <p className="muted small">Next check-in: {fmtDate(state.coach.nextCheckIn)}</p>}
        </div>
      ) : null}

      <h3 className="section">Weekly review</h3>
      {insights.length ? insights.map((i) => <InsightCard key={i.id} i={i} />) : <p className="muted small">Log a few workouts and runs and your review will appear here.</p>}

      <h3 className="section">Check in with Claude</h3>
      <div className="card steps">
        <div className={`step ${ciFresh ? 'done' : ''}`}>
          <span className="num">1</span>
          <div>
            <b>Log a check-in</b>
            <p className="muted small">{ciFresh ? `Done ${fmtDate(lastCi!.date)}.` : 'Weight, how you feel, photos (optional).'}</p>
            {!ciFresh && <button className="ghost small-btn" onClick={onCheckIn}>New check-in</button>}
          </div>
        </div>
        <div className="step">
          <span className="num">2</span>
          <div>
            <b>Send the coach pack to Claude</b>
            <p className="muted small">{assessment ? 'First time: this is sent as an initial assessment, including your run history.' : 'Includes your coach log, so Claude remembers previous check-ins.'} Share it into a chat in your Claude project.</p>
            <label className="check-row small"><input type="checkbox" checked={includePhotos} onChange={(e) => setIncludePhotos(e.target.checked)} /> Include progress photos (first and latest)</label>
            <div className="row">
              <button className="primary" onClick={sendPack}>Share coach pack</button>
              <button className="ghost small-btn" onClick={async () => setStatus((await copy(buildCoachPack(getState(), { assessment }))) ? 'Copied as text.' : 'Copy failed.')}>Copy text</button>
            </div>
            {status && <p className="small hint">{status}</p>}
          </div>
        </div>
        <div className="step">
          <span className="num">3</span>
          <div style={{ flex: 1 }}>
            <b>Paste Claude’s reply</b>
            <p className="muted small">Copy Claude's whole response (it ends with a JSON block) and paste it here.</p>
            <textarea rows={4} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Paste here…" />
            <button className="primary" disabled={!reply.trim()} onClick={parse}>Review changes</button>
            {err && <p className="small warn">{err}</p>}
          </div>
        </div>
      </div>

      {parsed && (
        <div className="card accent">
          <h3>Review before importing</h3>
          {parsed.reply.summary && <p className="small">{parsed.reply.summary}</p>}
          {parsed.items.length === 0 && <p className="muted small">No programme changes.</p>}
          {parsed.items.map((it, i) => (
            <label key={i} className={`check-row small ${it.ok ? '' : 'warn'}`}>
              <input type="checkbox" disabled={!it.ok} checked={accept[i]} onChange={(e) => setAccept(accept.map((a, j) => (j === i ? e.target.checked : a)))} />
              {it.text}
            </label>
          ))}
          {parsed.reply.run_targets?.weekly_km && <p className="small">Run target: {parsed.reply.run_targets.weekly_km} km/week. {parsed.reply.run_targets.notes}</p>}
          {parsed.reply.focus?.length ? <p className="small">Focus: {parsed.reply.focus.join(' · ')}</p> : null}
          {parsed.reply.next_checkin_days && <p className="small">Next check-in in {parsed.reply.next_checkin_days} days.</p>}
          <div className="row">
            <button className="primary" onClick={apply}>Import</button>
            <button className="ghost" onClick={() => setParsed(null)}>Cancel</button>
          </div>
        </div>
      )}

      {state.coachLog.length > 0 && (
        <>
          <h3 className="section">Coach log</h3>
          {[...state.coachLog].reverse().map((c) => (
            <details key={c.id} className="card">
              <summary><b>{fmtDate(c.date)}</b> <span className="muted small">· {c.changes.length} change{c.changes.length === 1 ? '' : 's'}</span></summary>
              <p className="small">{c.summary}</p>
              {c.changes.length > 0 && <ul className="small">{c.changes.map((x, i) => <li key={i}>{x}</li>)}</ul>}
              {c.notesForNext && <p className="small muted">Next time: {c.notesForNext}</p>}
              <button className="ghost danger small-btn" onClick={() => confirm('Remove this log entry? (Plan changes stay.)') && setState((s) => ({ ...s, coachLog: s.coachLog.filter((x) => x.id !== c.id) }))}>Delete</button>
            </details>
          ))}
        </>
      )}

      <h3 className="section">Setup</h3>
      <details className="card">
        <summary><b>Set up your Claude project (one time)</b></summary>
        <ol className="small setup">
          <li>In the Claude app or claude.ai, create a new <b>Project</b> called "Personal trainer". Pin it.</li>
          <li>Paste these into the project's <b>instructions</b>:
            <div className="row"><button className="ghost small-btn" onClick={async () => setStatus((await copy(projectInstructions())) ? 'Instructions copied.' : 'Copy failed.')}>Copy instructions</button></div>
          </li>
          <li>Add the research library to the project's <b>files / knowledge</b>:
            <div className="row"><button className="ghost small-btn" onClick={() => download('research-library.txt', researchMarkdown())}>Download research library</button></div>
          </li>
          <li>For each check-in, start a <b>new chat in that project</b> and share the coach pack (step 2 above). The coach log inside the pack gives Claude its memory, so long chats aren't needed.</li>
        </ol>
      </details>

      <details className="card">
        <summary><b>Research library ({STUDIES.length} studies)</b></summary>
        {STUDIES.map((s) => (
          <div key={s.id} className="study">
            <p className="small"><b>{s.takeaway}</b></p>
            <p className="tiny muted"><a href={pubmedUrl(s)} target="_blank" rel="noreferrer">{s.citation}</a></p>
            <p className="tiny">In the app: {s.appRule}</p>
          </div>
        ))}
      </details>
    </div>
  );
}
