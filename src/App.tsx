import { useEffect, useState } from 'react';
import { LogScreen } from './screens/LogScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { CoachScreen } from './screens/CoachScreen';
import { PlanScreen } from './screens/PlanScreen';
import { requestPersistentStorage } from './lib/db';
import { RestTimerProvider } from './components/RestTimer';
import { UpdateBanner } from './components/UpdateBanner';

type Tab = 'log' | 'history' | 'coach' | 'plan';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'log', label: 'Log', icon: '✎' },
  { id: 'history', label: 'History', icon: '☰' },
  { id: 'coach', label: 'Coach', icon: '★' },
  { id: 'plan', label: 'Plan', icon: '▦' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('log');
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  return (
    <RestTimerProvider>
      <div className="app">
        <header className="topbar">
          <h1>{settingsOpen ? 'Settings' : TABS.find((t) => t.id === tab)!.label}</h1>
          <button className="icon-btn" aria-label={settingsOpen ? 'Close settings' : 'Settings'} onClick={() => setSettingsOpen((o) => !o)}>
            {settingsOpen ? '✕' : '⚙'}
          </button>
        </header>

        <UpdateBanner />
        <main className="content">
          {settingsOpen ? (
            <SettingsScreen />
          ) : tab === 'log' ? (
            <LogScreen />
          ) : tab === 'history' ? (
            <HistoryScreen />
          ) : tab === 'coach' ? (
            <CoachScreen />
          ) : (
            <PlanScreen onStarted={() => setTab('log')} />
          )}
        </main>

        <nav className="tabbar">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={!settingsOpen && tab === t.id ? 'active' : ''}
              onClick={() => { setTab(t.id); setSettingsOpen(false); }}
            >
              <span className="tab-icon" aria-hidden>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </RestTimerProvider>
  );
}
