// Installable web app: service worker registration, persistent storage, and an
// "Install app" button. Chrome/Edge/Android fire beforeinstallprompt; iOS Safari has no
// prompt, so we show the Share → Add to Home Screen steps instead.

import { useEffect, useState } from 'react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
let swReg: ServiceWorkerRegistration | undefined;
let updateReady = false;

/** The build this page runs: the hashed name of its main script. */
const scriptOf = (html: string) => html.match(/assets\/index-[\w-]+\.js/)?.[0];
const runningBuild = () => [...document.scripts].map((s) => s.src).find((s) => /assets\/index-[\w-]+\.js/.test(s))?.match(/assets\/index-[\w-]+\.js/)?.[0];

/** Fetch the live page (skipping every cache) and compare its build with this one. */
export async function checkForUpdate(): Promise<boolean> {
  if (updateReady) return true;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const live = scriptOf(await res.text());
    const mine = runningBuild();
    if (live && mine && live !== mine) {
      updateReady = true;
      void swReg?.update().catch(() => undefined);
      notify();
    }
  } catch {
    /* offline: try again later */
  }
  return updateReady;
}

/** A new version is out: a banner offering to reload (the game saves first). */
export function UpdateBanner({ beforeReload }: { beforeReload?: () => Promise<unknown> }) {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    listeners.add(f);
    return () => void listeners.delete(f);
  }, []);
  if (!updateReady) return null;
  return (
    <div className="update-banner" role="status">
      A new version of Film it! is ready.
      <button onClick={async () => { await beforeReload?.().catch(() => undefined); location.reload(); }}>Update now</button>
    </div>
  );
}
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

export function initPwa() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
      .then((reg) => { swReg = reg; })
      .catch(() => { /* offline support is optional */ });
  }
  // Installed apps often resume without reloading: look for a new version on start, whenever
  // the app comes back to the foreground, and every 20 minutes.
  if (import.meta.env.PROD) {
    void checkForUpdate();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void checkForUpdate(); });
    setInterval(() => void checkForUpdate(), 20 * 60 * 1000);
  }
  // Ask the browser not to evict saves under storage pressure.
  navigator.storage?.persist?.().catch(() => undefined);
}

export const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

const isIos = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);

export function InstallButton({ className = '' }: { className?: string }) {
  const [, force] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    listeners.add(f);
    return () => void listeners.delete(f);
  }, []);
  if (isStandalone()) return null;
  const canPrompt = !!deferred;
  return (
    <>
      <button
        className={`install-btn ${className}`}
        onClick={async () => {
          if (deferred) {
            await deferred.prompt();
            await deferred.userChoice.catch(() => undefined);
            deferred = null;
            notify();
          } else setHelp(!help);
        }}
      >
        ⤓ Install app
      </button>
      {help && !canPrompt && (
        <div className="install-help small" role="note">
          {isIos()
            ? <>In Safari tap <strong>Share</strong> (□↑), then <strong>Add to Home Screen</strong>.</>
            : <>Open the browser menu (⋮) and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</>}
        </div>
      )}
    </>
  );
}
