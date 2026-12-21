import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Profile } from '../engine/types';
import { downloadSave, saves, type SaveStatus } from './persist';

interface GameStore {
  profile: Profile | null;
  open: (p: Profile) => void;
  /** Save, check it worked, then go back to the title. Resolves false (and stays) if the save failed. */
  quit: () => Promise<boolean>;
  close: () => void;
  /** Replace the profile with a new one (engine functions return new profiles). */
  update: (fn: (p: Profile) => Profile) => void;
  saveStatus: SaveStatus;
}

/** Exported for optional use (e.g. the menu, which also renders on the title screen). */
export const GameCtx = createContext<GameStore | null>(null);
const Ctx = GameCtx;

export function GameProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(saves().status);
  const latest = useRef<Profile | null>(null);
  latest.current = profile;

  useEffect(() => {
    saves().onStatus = setSaveStatus;
    return () => { saves().onStatus = undefined; };
  }, []);

  // Autosave whenever the profile changes. A failure keeps the progress in memory and says so.
  useEffect(() => {
    if (profile) void saves().save(profile);
  }, [profile]);

  // Last chance to write when the page is hidden or closed.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden' && latest.current) void saves().flush(); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const open = useCallback((p: Profile) => {
    // The universe being opened may be another slot: listen to its save status.
    saves().onStatus = setSaveStatus;
    setSaveStatus(saves().status);
    setProfile(p);
  }, []);
  const close = useCallback(() => setProfile(null), []);
  const quit = useCallback(async () => {
    if (latest.current) await saves().save(latest.current);
    const s = await saves().flush();
    if (s.kind === 'error' || s.kind === 'conflict') return false;
    setProfile(null);
    return true;
  }, []);
  const update = useCallback((fn: (p: Profile) => Profile) => setProfile((p) => (p ? fn(p) : p)), []);

  return (
    <Ctx.Provider value={{ profile, open, quit, close, update, saveStatus }}>
      {saveStatus.kind === 'error' && profile && (
        <div className="save-error" role="alert">
          ⚠ {saveStatus.reason} Your progress is safe while this page stays open.
          <span className="save-error-actions">
            <button onClick={() => void saves().save(profile)}>Retry</button>
            <button onClick={() => downloadSave(profile)}>Export save</button>
          </span>
        </div>
      )}
      {saveStatus.kind === 'conflict' && (
        <div className="save-error" role="alert">
          ⚠ This studio was saved in another tab or window. To avoid overwriting newer progress, this tab no longer saves.
          <span className="save-error-actions">
            <button onClick={() => location.reload()}>Reload</button>
            {profile && <button onClick={() => downloadSave(profile)}>Export this tab's copy</button>}
          </span>
        </div>
      )}
      {children}
    </Ctx.Provider>
  );
}

export function useGame(): GameStore {
  const c = useContext(Ctx);
  if (!c) throw new Error('useGame outside GameProvider');
  return c;
}

/** For screens that only render with a profile loaded. */
export function useProfile(): Profile {
  const { profile } = useGame();
  if (!profile) throw new Error('No profile loaded');
  return profile;
}
