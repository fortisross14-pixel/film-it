import { music } from '../audio';
// Title screen: one permanent studio. Continue it, or found it the first time.
// The save is read from IndexedDB (or the localStorage copy) without ever crashing: a damaged
// save offers Import or Start over, never a silent wipe.

import { useEffect, useState } from 'react';
import { importSave, type LoadResult } from '../../engine/save';
import { newProfile } from '../../engine/profile';
import { runningCareers } from '../../engine/career';
import { money } from '../../engine/format';
import { useGame } from '../store';
import { SettingsButton } from '../prefs';
import { InstallButton } from '../pwa';
import { art } from '../art';
import { downloadSave, pickSaveFile, saves } from '../persist';

export function TitleScreen() {
  useEffect(() => { music(true); return () => music(false); }, []);
  const { open } = useGame();
  const [save, setSave] = useState<LoadResult | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const reload = () => saves().load().then(setSave, () => setSave({ status: 'corrupt', message: 'Browser storage could not be read.' }));
  useEffect(() => { void reload(); }, []);
  const p = save?.profile;
  const unreadable = save && !p && save.status !== 'empty';

  const doImport = async () => {
    const text = await pickSaveFile();
    if (!text) return;
    const r = importSave(text);
    if (!r.profile) return setNote(r.message ?? 'That file is not a Film it! save.');
    if (p && !confirm(`Replace your current studio (${p.filmography.length} films) with the imported one (${r.profile.filmography.length} films)? Export your current studio first if you may want it back.`)) return;
    saves().adopt(r.profile);
    open(r.profile);
  };

  return (
    <div className="screen center title-screen" style={{ backgroundImage: `url(${art('home-bg')})` }}>
      <h1 className="title-logo"><img src={art('logo')} alt="Film it!" /></h1>
      <img className="title-hero" src={art('home-hero')} alt="" />
      <div className="row">
        <InstallButton />
        <SettingsButton />
      </div>
      <div className="slots">
        <div className={`card slot ${!p && !unreadable ? 'bare' : ''}`}>
          {!save ? (
            <p className="muted">Opening the studio…</p>
          ) : p ? (
            <>
              <div className="slot-title">Welcome back</div>
              {save.message && <p className="small muted">{save.message}</p>}
              <p className="muted">
                {money(p.money)} · {runningCareers(p).length} director{runningCareers(p).length === 1 ? '' : 's'} at work · {p.filmography.length} film{p.filmography.length === 1 ? '' : 's'}
              </p>
              <button className="primary" onClick={() => open(p)}>Continue ▶</button>
            </>
          ) : unreadable ? (
            <>
              <p className="bad">{save.message ?? 'The save could not be read.'}</p>
              {save.status === 'newer' && <p className="small">Reload the page to get the latest version of the game.</p>}
              <div className="row">
                <button onClick={doImport}>Import a save file</button>
                {save.status !== 'newer' && (
                  <button className="danger" onClick={async () => {
                    if (!confirm('Start a new studio? The unreadable save is deleted for good. Import a save file instead if you have one.')) return;
                    await saves().erase();
                    void reload();
                  }}>Start over</button>
                )}
              </div>
            </>
          ) : (
            <>
              <button className="primary big-cta" onClick={() => open(newProfile('Player'))}>Play ▶</button>
              <button className="link small" onClick={doImport}>Import a save file</button>
            </>
          )}
          {note && <p className="bad small">{note}</p>}
        </div>
      </div>
      {p && (
        <div className="row erase">
          <button className="link small" onClick={() => downloadSave(p)}>Export save</button>
          <button className="link small" onClick={doImport}>Import</button>
          <button className="link small" onClick={async () => {
            if (!confirm('Erase all progress? Every career, film and unlock is lost. Export a save first if you may want it back. This cannot be undone.')) return;
            if (!confirm('Really erase the whole studio?')) return;
            await saves().erase();
            void reload();
          }}>Erase progress</button>
        </div>
      )}
    </div>
  );
}
