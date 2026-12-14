import { useEffect, useRef, useState } from 'react';
import { exportBackup, importBackup, localDate } from '../lib/db';
import { REST_CHOICES, getRestSeconds, setRestSeconds } from '../lib/settings';
import { formatClock } from '../lib/format';

export function SettingsScreen() {
  const [rest, setRest] = useState(getRestSeconds());
  const [status, setStatus] = useState<string | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const offline = typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller;

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
  }, []);

  async function download() {
    const data = await exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gym-coach-backup-${localDate()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Revoking at once can cancel the download on some phones.
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setStatus(`Backup saved: ${data.workouts.length} workouts.`);
  }

  async function restore(file: File) {
    try {
      const data = JSON.parse(await file.text());
      if (!confirm('Replace ALL workouts on this phone with the ones in this backup?')) return;
      const n = await importBackup(data);
      setStatus(`Restored ${n.workouts} workouts and ${n.customExercises} custom exercises.`);
    } catch (e) {
      setStatus(e instanceof SyntaxError ? 'That file is not a Gym Coach backup.' : (e as Error).message);
    }
  }

  return (
    <div className="settings">
      <section className="card">
        <h2>Rest timer</h2>
        <p className="muted small">Starts after each set you log.</p>
        <div className="row">
          {REST_CHOICES.map((s) => (
            <button key={s} className={s === rest ? 'primary' : ''} onClick={() => { setRestSeconds(s); setRest(s); }}>
              {formatClock(s)}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Backup</h2>
        <p className="muted small">
          Your workouts live only on this phone. Save a backup now and then (for example to Google Drive) so a reset or a new phone doesn't lose them.
        </p>
        <div className="row">
          <button className="primary" onClick={() => void download()}>Save backup file</button>
          <button onClick={() => fileRef.current?.click()}>Restore from file</button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f); e.target.value = ''; }}
        />
        {status && <p className="small" role="status">{status}</p>}
        {persisted === false && (
          <p className="small warn-text">The browser hasn't promised to keep this data yet. Installing the app to your home screen usually fixes that; until then, keep backups.</p>
        )}
        {persisted === true && <p className="small muted">✓ Storage is kept: the browser won't clear your data to save space.</p>}
        <p className="small muted">Version: {typeof __BUILD_TIME__ === 'undefined' ? 'dev' : __BUILD_TIME__}</p>
        <p className="small muted">{offline ? '✓ Works offline: the app is saved on this phone.' : 'Offline use starts once the installed app has loaded once.'}</p>
      </section>
    </div>
  );
}
