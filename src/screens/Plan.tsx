import { useState } from 'react';
import { setState, uid, useStore } from '../store';
import { EXERCISES, EXERCISE_BY_ID, PATTERN_LABEL, isAvailable, type Pattern } from '../data/exercises';
import type { TemplateItem, WorkoutTemplate } from '../types';
import { MUSCLE_BY_ID, secondaryMuscles } from '../data/muscles';
import { estimateMinutes } from '../lib/stats';
import { Icon } from '../components/Icon';
import { fmtRest } from '../lib/stats';
import { openExercise } from './ExerciseDetail';
import { templateMuscles } from './Today';
import { addToSuperset, blocks, canMove, moveBlock, moveItem, removeFromSuperset, tidySupersets } from '../lib/superset';

function updateTemplate(id: string, fn: (t: WorkoutTemplate) => WorkoutTemplate) {
  setState((s) => ({ ...s, templates: s.templates.map((t) => (t.id === id ? fn(t) : t)) }));
}

export function Plan() {
  const { templates, equipment, nextTemplate, availability } = useStore((s) => s);
  const [sel, setSel] = useState(nextTemplate % Math.max(1, templates.length));
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [supersetFor, setSupersetFor] = useState<{ tid: string; index: number } | null>(null);
  const t = templates[Math.min(sel, templates.length - 1)];
  const mins = t ? estimateMinutes(t.items) : 0;
  const muscles = t ? templateMuscles(t.items) : [];
  const secondary = t ? [...new Set(t.items.flatMap((it) => secondaryMuscles(it.exerciseId)))].filter((m) => !muscles.includes(m)) : [];

  return (
    <div className="screen">
      <header className="hero">
        <h1>Plan</h1>
        <p className="muted small">Workouts rotate in order. Missed one? Just do the next. Never cram two into a day.</p>
      </header>

      <div className="day-tabs">
        {templates.map((x, i) => (
          <button key={x.id} className={i === sel ? 'on' : ''} onClick={() => { setSel(i); setEditing(false); }}>
            {x.name}{i === nextTemplate % templates.length ? ' •' : ''}
          </button>
        ))}
        <button onClick={() => {
          const id = uid();
          setState((s) => ({ ...s, templates: [...s.templates, { id, name: `Workout ${String.fromCharCode(65 + s.templates.length)}`, focus: 'Custom', items: [] }] }));
          setSel(templates.length);
          setEditing(true);
        }} aria-label="New workout"><Icon name="plus" size={16} /></button>
      </div>

      {t && (
        <div className="card">
          <div className="row between" style={{ alignItems: 'flex-start' }}>
            <div className="grow">
              {editing ? (
                <>
                  <input className="title-input" value={t.name} onChange={(e) => updateTemplate(t.id, (x) => ({ ...x, name: e.target.value }))} />
                  <input value={t.focus} onChange={(e) => updateTemplate(t.id, (x) => ({ ...x, focus: e.target.value }))} />
                </>
              ) : (
                <>
                  <h2>{t.name} {sel === nextTemplate % templates.length && <span className="pill green">next up</span>}</h2>
                  <p className="muted small" style={{ margin: 0 }}>{t.items.length} exercises · ~{mins} min{t.focus ? ` · ${t.focus}` : ''}</p>
                  {mins > availability.minutes + 5 && <p className="tiny warn" style={{ margin: '4px 0 0' }}>Longer than your {availability.minutes} min. Consider shorter rests or fewer accessory sets.</p>}
                </>
              )}
            </div>
            <button className={editing ? 'primary small-btn' : 'ghost small-btn'} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>
          </div>

          {!editing && (muscles.length > 0 || secondary.length > 0) && (
            <div className="muscle-chips">
              {muscles.map((m) => <span key={m} className="primary-m">{MUSCLE_BY_ID[m].label}</span>)}
              {secondary.map((m) => <span key={m}>{MUSCLE_BY_ID[m].label}</span>)}
            </div>
          )}

          <ol className="items">
            {blocks(t.items).map((block, b, all) => {
              const rows = block.idx.map((i) => {
                const it = t.items[i];
                const ex = EXERCISE_BY_ID[it.exerciseId];
                const missing = ex && !isAvailable(ex, equipment);
                const member = block.superset ? block.idx.indexOf(i) : -1;
                const label = member >= 0 ? String.fromCharCode(65 + member) : String(i + 1);
                return editing ? (
                  <div key={i} className="item-edit">
                    <b className="small">{label}. {ex?.name ?? it.exerciseId}</b>
                    <ItemEditor templateId={t.id} index={i} item={it} items={t.items} onSuperset={() => setSupersetFor({ tid: t.id, index: i })} />
                  </div>
                ) : (
                  <button key={i} className="item-row list-row" style={{ padding: 0, border: 0 }} onClick={() => openExercise(it.exerciseId)}>
                    <span className="ex-index">{label}</span>
                    <div className="grow">
                      <p><b>{ex?.name ?? it.exerciseId}</b></p>
                      <p className="tiny muted">{it.sets} sets × {it.repMin}–{it.repMax} reps{member >= 0 ? '' : ` · rest ${fmtRest(it.restSec)}`}</p>
                      {missing && <p className="tiny warn">No equipment, will auto-swap</p>}
                    </div>
                    <span className="chev"><Icon name="chevron" size={18} /></span>
                  </button>
                );
              });
              if (!block.superset) return <li key={block.idx[0]}>{rows}</li>;
              const restSec = Math.max(...block.idx.map((i) => t.items[i].restSec));
              return (
                <li key={block.superset} className="superset plan-superset">
                  <div className="superset-head">
                    <Icon name="link" size={16} /><b>Superset</b>
                    <span className="tiny muted grow">{editing ? 'Alternate sets, rest after each round' : `Back to back, then rest ${fmtRest(restSec)}`}</span>
                    {editing && (
                      <span className="row tight">
                        <button className="ghost small-btn" aria-label="Move superset up" disabled={b === 0} onClick={() => updateTemplate(t.id, (x) => ({ ...x, items: moveBlock(x.items, b, -1) }))}>↑</button>
                        <button className="ghost small-btn" aria-label="Move superset down" disabled={b === all.length - 1} onClick={() => updateTemplate(t.id, (x) => ({ ...x, items: moveBlock(x.items, b, 1) }))}>↓</button>
                      </span>
                    )}
                  </div>
                  {rows}
                </li>
              );
            })}
          </ol>
          {t.items.length === 0 && <p className="muted small">No exercises yet. Tap Edit, then add some.</p>}
          {editing && (
            <div className="row">
              <button className="ghost" onClick={() => setAdding(t.id)}><Icon name="plus" size={16} />Add exercise</button>
              {templates.length > 1 && (
                <button className="ghost danger" onClick={() => {
                  if (!confirm(`Delete ${t.name}?`)) return;
                  setState((s) => ({ ...s, templates: s.templates.filter((x) => x.id !== t.id), nextTemplate: 0 }));
                  setSel(0); setEditing(false);
                }}>Delete workout</button>
              )}
            </div>
          )}
        </div>
      )}

      <p className="tiny muted">Tap an exercise for its history and records. Session time is estimated from sets and rest times.</p>

      {adding && <ExercisePicker onClose={() => setAdding(null)} onPick={(exerciseId) => {
        updateTemplate(adding, (x) => ({ ...x, items: [...x.items, { exerciseId, sets: 3, repMin: 8, repMax: 12, restSec: 120 }] }));
        setAdding(null);
      }} />}

      {supersetFor && (() => {
        const tpl = templates.find((x) => x.id === supersetFor.tid);
        const anchor = tpl?.items[supersetFor.index];
        if (!tpl || !anchor) return null;
        const pick = (p: Parameters<typeof addToSuperset<TemplateItem>>[2]) => {
          updateTemplate(tpl.id, (x) => ({ ...x, items: addToSuperset(x.items, supersetFor.index, p).list }));
          setSupersetFor(null);
        };
        return (
          <ExercisePicker
            title={`Superset with ${EXERCISE_BY_ID[anchor.exerciseId]?.name ?? anchor.exerciseId}`}
            note="Pick one already in this workout to move it here, or add a new one. You'll alternate sets and rest after each round."
            inWorkout={tpl.items
              .map((it, index) => ({ it, index }))
              .filter(({ it, index }) => index !== supersetFor.index && (!anchor.superset || it.superset !== anchor.superset))
              .map(({ it, index }) => ({ index, name: EXERCISE_BY_ID[it.exerciseId]?.name ?? it.exerciseId, detail: `${it.superset ? 'in another superset · ' : ''}moves here` }))}
            onPickExisting={(from) => pick({ from })}
            onPick={(exerciseId) => pick({ fresh: { exerciseId, sets: anchor.sets, repMin: 8, repMax: 12, restSec: anchor.restSec } })}
            onClose={() => setSupersetFor(null)}
          />
        );
      })()}
    </div>
  );
}

function ItemEditor({ templateId, index, item, items, onSuperset }: { templateId: string; index: number; item: TemplateItem; items: TemplateItem[]; onSuperset: () => void }) {
  const set = (patch: Partial<TemplateItem>) =>
    updateTemplate(templateId, (t) => ({ ...t, items: t.items.map((x, i) => (i === index ? { ...x, ...patch } : x)) }));
  const move = (d: number) => updateTemplate(templateId, (t) => ({ ...t, items: moveItem(t.items, index, d) }));
  return (
    <div className="item-editor">
      <label className="mini">Sets<input type="number" value={item.sets} onChange={(e) => set({ sets: Math.max(1, Number(e.target.value)) })} /></label>
      <label className="mini">Reps<input type="number" value={item.repMin} onChange={(e) => set({ repMin: Number(e.target.value) })} /></label>
      <label className="mini">to<input type="number" value={item.repMax} onChange={(e) => set({ repMax: Number(e.target.value) })} /></label>
      <label className="mini">Rest s<input type="number" step={15} value={item.restSec} onChange={(e) => set({ restSec: Number(e.target.value) })} /></label>
      <div className="row tight">
        <button className="ghost small-btn" aria-label="Move up" disabled={!canMove(items, index, -1)} onClick={() => move(-1)}>↑</button>
        <button className="ghost small-btn" aria-label="Move down" disabled={!canMove(items, index, 1)} onClick={() => move(1)}>↓</button>
        <button className="ghost small-btn danger" aria-label="Remove" onClick={() => updateTemplate(templateId, (t) => ({ ...t, items: tidySupersets(t.items.filter((_, i) => i !== index)) }))}>✕</button>
      </div>
      <div className="row tight">
        <button className="ghost small-btn" onClick={onSuperset}><Icon name="link" size={14} />{item.superset ? 'Add to superset' : 'Superset'}</button>
        {item.superset && (
          <button className="ghost small-btn" onClick={() => updateTemplate(templateId, (t) => ({ ...t, items: removeFromSuperset(t.items, index).list }))}><Icon name="unlink" size={14} />Take out</button>
        )}
      </div>
    </div>
  );
}

export function ExercisePicker({ onClose, onPick, title = 'Add exercise', note, inWorkout, onPickExisting }: {
  onClose: () => void;
  onPick: (id: string) => void;
  title?: string;
  note?: string;
  /** Exercises already in the workout, shown first (e.g. to move one into a superset). */
  inWorkout?: { index: number; name: string; detail: string }[];
  onPickExisting?: (index: number) => void;
}) {
  const equipment = useStore((s) => s.equipment);
  const [q, setQ] = useState('');
  const groups = Object.keys(PATTERN_LABEL) as Pattern[];
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {note && <p className="muted small">{note}</p>}
        <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={!inWorkout?.length} />
        {!!inWorkout?.length && onPickExisting && (
          <div>
            <p className="eyebrow">In this workout</p>
            {inWorkout.filter((w) => w.name.toLowerCase().includes(q.toLowerCase())).map((w) => (
              <button key={w.index} className="option" onClick={() => onPickExisting(w.index)}>
                <span>{w.name}</span><span className="tiny muted">{w.detail}</span>
              </button>
            ))}
          </div>
        )}
        {groups.map((g) => {
          const list = EXERCISES.filter((e) => e.pattern === g && e.name.toLowerCase().includes(q.toLowerCase()));
          if (!list.length) return null;
          return (
            <div key={g}>
              <p className="eyebrow">{PATTERN_LABEL[g]}</p>
              {list.map((e) => (
                <button key={e.id} className={`option ${isAvailable(e, equipment) ? '' : 'unavailable'}`} onClick={() => onPick(e.id)}>
                  {e.name}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
