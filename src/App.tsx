import { useEffect, useState } from 'react';
import { useStore } from './store';
import { Today } from './screens/Today';
import { Workout } from './screens/Workout';
import { Runs } from './screens/Runs';
import { Plan } from './screens/Plan';
import { History } from './screens/History';
import { Me } from './screens/Me';
import { Coach } from './screens/Coach';
import { CheckInForm } from './screens/Body';

export type Tab = 'today' | 'plan' | 'runs' | 'progress' | 'coach' | 'me';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'today', label: 'Today', icon: '◉' },
  { id: 'plan', label: 'Plan', icon: '☰' },
  { id: 'runs', label: 'Runs', icon: '➶' },
  { id: 'progress', label: 'Progress', icon: '↗' },
  { id: 'coach', label: 'Coach', icon: '✦' },
];

export function App() {
  const activeId = useStore((s) => s.activeSessionId);
  const [tab, setTab] = useState<Tab>('today');
  const [inWorkout, setInWorkout] = useState(!!activeId);
  const [runFormOpen, setRunFormOpen] = useState(false);
  const [checkIn, setCheckIn] = useState(false);

  useEffect(() => {
    const open = () => setInWorkout(true);
    window.addEventListener('mpt:open-workout', open);
    return () => window.removeEventListener('mpt:open-workout', open);
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  if (activeId && inWorkout) {
    return <Workout sessionId={activeId} onMinimize={() => setInWorkout(false)} />;
  }

  const go = (t: Tab) => { setTab(t); setRunFormOpen(false); };

  return (
    <>
      <main>
        {tab === 'today' && (
          <Today
            onResume={() => setInWorkout(true)}
            onLogRun={() => { setRunFormOpen(true); setTab('runs'); }}
            onCheckIn={() => setCheckIn(true)}
            go={go}
          />
        )}
        {tab === 'plan' && <Plan />}
        {tab === 'runs' && <Runs key={String(runFormOpen)} startOpen={runFormOpen} />}
        {tab === 'progress' && <History onCheckIn={() => setCheckIn(true)} />}
        {tab === 'coach' && <Coach onCheckIn={() => setCheckIn(true)} />}
        {tab === 'me' && <Me />}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>
            <span className="icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {checkIn && <CheckInForm onClose={() => setCheckIn(false)} />}
    </>
  );
}
