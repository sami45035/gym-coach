import { useEffect, useState } from 'react';
import { isNative } from '../lib/platform';

/**
 * Registers the offline service worker (built app only) and offers "Reload" when a new
 * version has been downloaded. Data is in IndexedDB, so reloading loses nothing.
 */
export function UpdateBanner() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    // The APK carries its own files; updates come as a new APK.
    if (isNative || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const sw = navigator.serviceWorker;
    // On the very first visit there is no controller yet; don't reload when the worker takes over.
    const hadController = !!sw.controller;
    let reloading = false;
    const onChange = () => { if (hadController && !reloading) { reloading = true; location.reload(); } };
    sw.addEventListener('controllerchange', onChange);
    let onVisible: (() => void) | undefined;
    void sw.register('./sw.js').then((reg) => {
      if (reg.waiting && sw.controller) setWaiting(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        next?.addEventListener('statechange', () => { if (next.state === 'installed' && sw.controller) setWaiting(next); });
      });
      // Look for a new version whenever the app comes back to the front.
      onVisible = () => { if (document.visibilityState === 'visible') void reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', onVisible);
    });
    return () => {
      sw.removeEventListener('controllerchange', onChange);
      if (onVisible) document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (!waiting) return null;
  return (
    <div className="update-banner" role="status">
      <span>A new version is ready.</span>
      <button className="primary" onClick={() => waiting.postMessage('skipWaiting')}>Reload</button>
    </div>
  );
}
