import { useState } from 'react';
import { exerciseFrames, watchHowUrl } from '../data/exerciseImages';
import { Icon } from './Icon';

/** Start/end photos crossfading like a short loop. Tap to enlarge. Falls back to a "Watch how" video search link. */
export function ExerciseDemo({ id, name, compact }: { id: string; name: string; compact?: boolean }) {
  const frames = exerciseFrames(id);
  const [big, setBig] = useState(false);
  const watch = (
    <a className="watch-how" href={watchHowUrl(name)} target="_blank" rel="noreferrer">
      <Icon name="play" size={14} />Watch how
    </a>
  );
  if (!frames) return <div className="demo-none">{watch}</div>;
  return (
    <>
      <div className={`demo ${compact ? 'compact' : ''}`}>
        <button className="demo-frames" onClick={() => setBig(true)} aria-label={`Show how to do ${name}, larger`}>
          <img src={frames[0]} alt={`${name}: start position`} loading="lazy" decoding="async" />
          <img src={frames[1]} alt={`${name}: end position`} loading="lazy" decoding="async" className="end" />
          <span className="demo-zoom"><Icon name="expand" size={14} /></span>
        </button>
        {watch}
      </div>
      {big && (
        <div className="lightbox" onClick={() => setBig(false)} role="dialog" aria-label={`How to do ${name}`}>
          <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h3 style={{ margin: 0 }}>{name}</h3>
              <button className="ghost icon-btn" aria-label="Close" onClick={() => setBig(false)}><Icon name="close" /></button>
            </div>
            <div className="demo-frames big">
              <img src={frames[0]} alt={`${name}: start position`} />
              <img src={frames[1]} alt={`${name}: end position`} className="end" />
            </div>
            <div className="demo-pair">
              <figure><img src={frames[0]} alt="" /><figcaption>Start</figcaption></figure>
              <figure><img src={frames[1]} alt="" /><figcaption>End</figcaption></figure>
            </div>
            <div className="row between">
              {watch}
              <span className="tiny muted">Photos: Free Exercise DB (public domain)</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
