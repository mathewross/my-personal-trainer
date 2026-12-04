import { useEffect, useState } from 'react';
import { useStore } from './store';
import { Today } from './screens/Today';
import { Workout, WorkoutSummary } from './screens/Workout';
import { Runs } from './screens/Runs';
import { Plan } from './screens/Plan';
import { History } from './screens/History';
import { Me } from './screens/Me';
import { Coach } from './screens/Coach';
import { CheckInForm } from './screens/Body';
import { ExerciseDetail } from './screens/ExerciseDetail';
import { Icon, type IconName } from './components/Icon';
import { autoSyncIntervals } from './lib/intervals';

export type Tab = 'today' | 'plan' | 'runs' | 'progress' | 'coach' | 'me';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Today', icon: 'home' },
  { id: 'plan', label: 'Plan', icon: 'dumbbell' },
  { id: 'runs', label: 'Runs', icon: 'route' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'coach', label: 'Coach', icon: 'coach' },
];

function useTheme() {
  const theme = useStore((s) => s.theme ?? 'dark');
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b0f14' : '#f2f4f7');
  }, [theme]);
}

export function App() {
  const activeId = useStore((s) => s.activeSessionId);
  const [tab, setTab] = useState<Tab>('today');
  const [inWorkout, setInWorkout] = useState(!!activeId);
  const [runFormOpen, setRunFormOpen] = useState(false);
  const [checkIn, setCheckIn] = useState(false);
  const [exercise, setExercise] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  useTheme();

  // Pull new runs from Intervals.icu when the app opens or comes back to the foreground.
  useEffect(() => {
    autoSyncIntervals();
    const onVis = () => document.visibilityState === 'visible' && autoSyncIntervals();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    const open = () => setInWorkout(true);
    const ex = (e: Event) => setExercise((e as CustomEvent<string>).detail);
    const sum = (e: Event) => setSummary((e as CustomEvent<string>).detail);
    window.addEventListener('mpt:open-workout', open);
    window.addEventListener('mpt:exercise', ex);
    window.addEventListener('mpt:summary', sum);
    return () => { window.removeEventListener('mpt:open-workout', open); window.removeEventListener('mpt:exercise', ex); window.removeEventListener('mpt:summary', sum); };
  }, []);

  const sheet = exercise && <ExerciseDetail id={exercise} onClose={() => setExercise(null)} />;

  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  if (activeId && inWorkout) {
    return <><Workout sessionId={activeId} onMinimize={() => setInWorkout(false)} />{sheet}</>;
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
            <span className="ico"><Icon name={t.icon} size={22} /></span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {checkIn && <CheckInForm onClose={() => setCheckIn(false)} />}
      {sheet}
      {summary && <WorkoutSummary id={summary} onClose={() => setSummary(null)} />}
    </>
  );
}
