import { useState } from 'react';
import { setState, uid, useStore } from '../store';
import { EXERCISES, EXERCISE_BY_ID, PATTERN_LABEL, isAvailable, type Pattern } from '../data/exercises';
import type { TemplateItem, WorkoutTemplate } from '../types';

function updateTemplate(id: string, fn: (t: WorkoutTemplate) => WorkoutTemplate) {
  setState((s) => ({ ...s, templates: s.templates.map((t) => (t.id === id ? fn(t) : t)) }));
}

export function Plan() {
  const { templates, equipment, nextTemplate } = useStore((s) => s);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  return (
    <div className="screen">
      <header className="hero">
        <h1>Plan</h1>
        <p className="muted">Workouts rotate in order. Missed one? Just do the next — never cram two into a day.</p>
      </header>

      {templates.map((t, ti) => {
        const isEditing = editing === t.id;
        return (
          <div key={t.id} className="card">
            <div className="row between">
              <div>
                {isEditing ? (
                  <input className="title-input" value={t.name} onChange={(e) => updateTemplate(t.id, (x) => ({ ...x, name: e.target.value }))} />
                ) : (
                  <h2>{t.name} {ti === nextTemplate % templates.length && <span className="tag easy">next</span>}</h2>
                )}
                {isEditing ? (
                  <input value={t.focus} onChange={(e) => updateTemplate(t.id, (x) => ({ ...x, focus: e.target.value }))} />
                ) : (
                  <p className="muted small">{t.focus}</p>
                )}
              </div>
              <button className="ghost small-btn" onClick={() => setEditing(isEditing ? null : t.id)}>{isEditing ? 'Done' : 'Edit'}</button>
            </div>

            <ol className="items">
              {t.items.map((it, i) => {
                const ex = EXERCISE_BY_ID[it.exerciseId];
                const missing = ex && !isAvailable(ex, equipment);
                return (
                  <li key={i}>
                    <div className="row between">
                      <span>{ex?.name ?? it.exerciseId}{missing && <span className="tiny warn"> · no equipment — will auto-swap</span>}</span>
                      {!isEditing && <span className="muted small">{it.sets} × {it.repMin}–{it.repMax}</span>}
                    </div>
                    {isEditing && <ItemEditor templateId={t.id} index={i} item={it} last={i === t.items.length - 1} />}
                  </li>
                );
              })}
            </ol>
            {isEditing && (
              <div className="row">
                <button className="ghost" onClick={() => setAdding(t.id)}>+ Add exercise</button>
                {templates.length > 1 && (
                  <button className="ghost danger" onClick={() => confirm(`Delete ${t.name}?`) && setState((s) => ({ ...s, templates: s.templates.filter((x) => x.id !== t.id), nextTemplate: 0 }))}>Delete workout</button>
                )}
              </div>
            )}
          </div>
        );
      })}

      <button className="ghost" onClick={() => {
        const id = uid();
        setState((s) => ({ ...s, templates: [...s.templates, { id, name: `Workout ${String.fromCharCode(65 + s.templates.length)}`, focus: 'Custom', items: [] }] }));
        setEditing(id);
      }}>+ New workout</button>

      {adding && <ExercisePicker onClose={() => setAdding(null)} onPick={(exerciseId) => {
        updateTemplate(adding, (t) => ({ ...t, items: [...t.items, { exerciseId, sets: 3, repMin: 8, repMax: 12, restSec: 120 }] }));
        setAdding(null);
      }} />}
    </div>
  );
}

function ItemEditor({ templateId, index, item, last }: { templateId: string; index: number; item: TemplateItem; last: boolean }) {
  const set = (patch: Partial<TemplateItem>) =>
    updateTemplate(templateId, (t) => ({ ...t, items: t.items.map((x, i) => (i === index ? { ...x, ...patch } : x)) }));
  const move = (d: number) =>
    updateTemplate(templateId, (t) => {
      const items = [...t.items];
      const [x] = items.splice(index, 1);
      items.splice(index + d, 0, x);
      return { ...t, items };
    });
  return (
    <div className="item-editor">
      <label className="mini">Sets<input type="number" value={item.sets} onChange={(e) => set({ sets: Math.max(1, Number(e.target.value)) })} /></label>
      <label className="mini">Reps<input type="number" value={item.repMin} onChange={(e) => set({ repMin: Number(e.target.value) })} /></label>
      <label className="mini">to<input type="number" value={item.repMax} onChange={(e) => set({ repMax: Number(e.target.value) })} /></label>
      <label className="mini">Rest s<input type="number" step={15} value={item.restSec} onChange={(e) => set({ restSec: Number(e.target.value) })} /></label>
      <div className="row tight">
        <button className="ghost small-btn" disabled={index === 0} onClick={() => move(-1)}>↑</button>
        <button className="ghost small-btn" disabled={last} onClick={() => move(1)}>↓</button>
        <button className="ghost small-btn danger" onClick={() => updateTemplate(templateId, (t) => ({ ...t, items: t.items.filter((_, i) => i !== index) }))}>✕</button>
      </div>
    </div>
  );
}

function ExercisePicker({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const equipment = useStore((s) => s.equipment);
  const [q, setQ] = useState('');
  const groups = Object.keys(PATTERN_LABEL) as Pattern[];
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Add exercise</h3>
        <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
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
