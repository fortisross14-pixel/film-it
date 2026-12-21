// Per-viewer display preferences (not part of the game save): text size and motion.
// game-ui-ux: text scalable to 200%; game-feel: reduce-motion option. The OS
// "reduce motion" setting is respected by default.

import { useContext, useEffect, useState } from 'react';
import { Sheet } from './components/ui';
import { InstallButton } from './pwa';
import { GameCtx } from './store';
import { downloadSave } from './persist';
import { setVolumes } from './audio';

export interface Prefs {
  textScale: number; // 1, 1.25, 1.5, 2
  motion: 'system' | 'full' | 'reduce';
  /** Volumes 0–1 (squared before use). */
  music: number;
  sfx: number;
  ambience: number;
}

const KEY = 'directors-cut:prefs';
const DEFAULTS: Prefs = { textScale: 1, motion: 'system', music: 0.5, sfx: 0.7, ambience: 0.5 };

function read(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

export function applyPrefs(p: Prefs) {
  const root = document.documentElement;
  root.style.fontSize = `${p.textScale * 100}%`;
  const systemReduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.dataset.motion = p.motion === 'reduce' || (p.motion === 'system' && systemReduce) ? 'reduce' : 'full';
  setVolumes({ music: p.music, sfx: p.sfx, ambience: p.ambience });
}

/** True when animations should be cut (setting or OS preference). */
export const reducedMotion = () => document.documentElement.dataset.motion === 'reduce';

export function SettingsButton() {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(read);
  const game = useContext(GameCtx);
  const [quitting, setQuitting] = useState(false);
  const [quitError, setQuitError] = useState(false);
  useEffect(() => {
    applyPrefs(prefs);
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* private mode: settings just won't persist */
    }
  }, [prefs]);
  return (
    <>
      <button className="icon ghost-btn settings-btn" aria-label="Menu and settings" onClick={() => setOpen(true)}>⚙</button>
      {open && (
        <Sheet title="Menu" onClose={() => setOpen(false)}>
          <div className="stack">
            <InstallButton className="wide" />
            {game?.profile && (
              <>
                <button className="wide" disabled={quitting} onClick={async () => {
                  setQuitting(true);
                  const ok = await game.quit();
                  setQuitting(false);
                  if (ok) setOpen(false);
                  else setQuitError(true);
                }}>{quitting ? 'Saving…' : 'Save & quit to title'}</button>
                {quitError && (
                  <p className="bad small">The save could not be written, so you were not sent to the title (you would lose progress). Export the save, then try again.</p>
                )}
                <SaveState />
                <button className="wide" onClick={() => downloadSave(game.profile!)}>Export save file</button>
              </>
            )}
            <div className="section-label">Text size</div>
            <div className="seg">
              {[1, 1.25, 1.5, 2].map((s) => (
                <button key={s} className={prefs.textScale === s ? 'on' : ''} onClick={() => setPrefs({ ...prefs, textScale: s })}>{Math.round(s * 100)}%</button>
              ))}
            </div>
            <div className="section-label">Motion</div>
            <div className="seg">
              {(['system', 'full', 'reduce'] as const).map((m) => (
                <button key={m} className={prefs.motion === m ? 'on' : ''} onClick={() => setPrefs({ ...prefs, motion: m })}>
                  {m === 'system' ? 'Device' : m === 'full' ? 'Full' : 'Reduced'}
                </button>
              ))}
            </div>
            <div className="section-label">Sound</div>
            {(['music', 'sfx', 'ambience'] as const).map((k) => (
              <label key={k} className="volume-row">
                <span>{k === 'music' ? 'Music' : k === 'sfx' ? 'Effects' : 'Ambience'}</span>
                <input type="range" min={0} max={1} step={0.05} value={prefs[k]} aria-label={`${k} volume`}
                  onChange={(e) => setPrefs({ ...prefs, [k]: Number(e.target.value) })} />
                <span className="small muted">{prefs[k] ? `${Math.round(prefs[k] * 100)}%` : 'Off'}</span>
              </label>
            ))}
            <p className="small muted">Your game saves automatically after every action. Export a save file now and then to keep a copy of your studio.</p>
          </div>
        </Sheet>
      )}
    </>
  );
}

// Apply stored prefs before first paint.
if (typeof document !== 'undefined') applyPrefs(read());

/** "Saved 12:04" / "Saving…" / "Not saved". */
export function SaveState() {
  const game = useContext(GameCtx);
  const s = game?.saveStatus;
  if (!s || s.kind === 'idle') return null;
  if (s.kind === 'saving') return <span className="save-state">Saving…</span>;
  if (s.kind === 'saved') return <span className="save-state ok">✓ Saved {new Date(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>;
  return <span className="save-state bad">⚠ Not saved</span>;
}
